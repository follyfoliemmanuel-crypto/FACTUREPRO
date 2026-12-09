import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { and, count, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { activationCodes, auditLog, payments, profiles } from "@/db/schema";
import { normalizeTogoPhone } from "@/lib/phone";
import { SUBSCRIPTION_DURATION_DAYS, SUBSCRIPTION_PRICE_FCFA } from "@/lib/subscription";
import { audit } from "./audit";
import { createAdminNotification, createUserNotification } from "./notifications";

export type Payment = typeof payments.$inferSelect;

/** Prolonge l'abonnement de 30 jours à partir de max(maintenant, fin actuelle). */
export async function extendSubscription(tx: Tx, userId: string, days = SUBSCRIPTION_DURATION_DAYS): Promise<Date> {
  const [row] = await tx
    .update(profiles)
    .set({
      subscriptionEndsAt: sql`greatest(coalesce(${profiles.subscriptionEndsAt}, now()), now()) + make_interval(days => ${days})`,
      updatedAt: sql`now()`,
    })
    .where(eq(profiles.userId, userId))
    .returning({ end: profiles.subscriptionEndsAt });
  if (!row?.end) throw new Error("Profil introuvable");
  return row.end;
}

// --- Codes d'activation ------------------------------------------------------

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O, 1/I

/** Format : FP-XXXX-XXXX-XXXX (60 bits d'aléa, tirage cryptographique). */
export function generateCode(): string {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `FP-${part()}-${part()}-${part()}`;
}

/** Normalise la saisie (espaces, tirets, minuscules) ; null si le format est impossible. */
export function normalizeCode(raw: unknown): string | null {
  const s = String(raw ?? "").toUpperCase().replace(/[\s-]/g, "");
  const body = s.startsWith("FP") ? s.slice(2) : s;
  if (!/^[A-Z0-9]{12}$/.test(body)) return null;
  return `FP-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8)}`;
}

export const hashCode = (code: string) => createHash("sha256").update(code).digest("hex");

function codeCipherKey(): Buffer | null {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret || secret.length < 16) return null;
  return createHash("sha256").update(`${secret}:fp-activation-code-v1`).digest();
}

export function encryptActivationCode(code: string): string | null {
  const key = codeCipherKey();
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(code, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptActivationCode(payload: string | null | undefined): string | null {
  if (!payload) return null;
  const key = codeCipherKey();
  if (!key) return null;
  const parts = payload.split(".");
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0], "base64url");
    const tag = Buffer.from(parts[1], "base64url");
    const encrypted = Buffer.from(parts[2], "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export interface AvailableClientCode {
  id: string;
  code: string;
  hint: string;
  expiresAt: Date | null;
  createdAt: Date;
}

export async function getMyAvailableActivationCodes(userId: string): Promise<AvailableClientCode[]> {
  const rows = await db
    .select({
      id: activationCodes.id,
      codeEncrypted: activationCodes.codeEncrypted,
      hint: activationCodes.hint,
      expiresAt: activationCodes.expiresAt,
      createdAt: activationCodes.createdAt,
    })
    .from(activationCodes)
    .where(
      and(
        eq(activationCodes.assignedToUserId, userId),
        eq(activationCodes.status, "active"),
        or(isNull(activationCodes.expiresAt), gt(activationCodes.expiresAt, sql`now()`)),
      ),
    )
    .orderBy(desc(activationCodes.createdAt))
    .limit(10);

  const out: AvailableClientCode[] = [];
  for (const r of rows) {
    const code = decryptActivationCode(r.codeEncrypted);
    if (code) out.push({ id: r.id, code, hint: r.hint, expiresAt: r.expiresAt, createdAt: r.createdAt });
  }
  return out;
}

export const CODE_ATTEMPTS_PER_HOUR = 5;

export type RedeemResult = { ok: true; endsAt: Date } | { ok: false; error: string };

/**
 * Activation par code : au plus 5 essais ratés par heure et par compte,
 * code à usage unique (verrou de ligne : deux utilisations simultanées impossibles).
 */
export async function redeemCode(userId: string, raw: unknown): Promise<RedeemResult> {
  const [{ failures }] = await db
    .select({ failures: count() })
    .from(auditLog)
    .where(and(eq(auditLog.actorId, userId), eq(auditLog.action, "code.failed"), gt(auditLog.createdAt, sql`now() - interval '1 hour'`)));
  if (failures >= CODE_ATTEMPTS_PER_HOUR) {
    return { ok: false, error: "Trop d'essais. Réessayez dans une heure ou contactez le support." };
  }
  const code = normalizeCode(raw);
  const result = code
    ? await db.transaction(async (tx) => {
        const [c] = await tx
          .select()
          .from(activationCodes)
          .where(eq(activationCodes.codeHash, hashCode(code)))
          .for("update");
        if (!c || c.status !== "active") return { kind: "invalid" as const };
        if (c.expiresAt && new Date(c.expiresAt).getTime() < Date.now()) return { kind: "expired" as const };
        if (c.assignedToUserId && c.assignedToUserId !== userId) return { kind: "invalid" as const };
        await tx
          .update(activationCodes)
          .set({ status: "used", usedBy: userId, usedAt: sql`now()`, codeEncrypted: null })
          .where(eq(activationCodes.id, c.id));
        const endsAt = await extendSubscription(tx, userId);
        await audit(userId, "code.redeemed", c.id, { hint: c.hint }, tx);
        return { kind: "ok" as const, endsAt };
      })
    : null;
  if (!result || result.kind === "invalid") {
    await audit(userId, "code.failed");
    return { ok: false, error: "Code invalide ou déjà utilisé." };
  }
  if (result.kind === "expired") {
    await audit(userId, "code.failed", undefined, { reason: "expired" });
    return { ok: false, error: "Ce code a expiré." };
  }
  try {
    await createAdminNotification({
      type: "code_redeemed",
      title: "Activation réussie",
      body: "Un compte a activé son abonnement avec un code.",
      href: "/admin/utilisateurs",
      metadata: { userId },
    });
    await createUserNotification({
      userId,
      type: "activation_success",
      title: "Votre abonnement est activé",
      body: `Votre code d'activation a été utilisé. Abonnement actif jusqu'au ${result.endsAt.toLocaleDateString("fr-FR")}.`,
      href: "/abonnement",
    });
  } catch {
    // ne pas bloquer l'activation si notif échoue
  }
  return { ok: true, endsAt: result.endsAt };
}

// --- Paiements déclarés --------------------------------------------------------

export const MAX_PENDING_PAYMENTS = 3;

export async function declarePayment(
  userId: string,
  raw: { method?: unknown; phone?: unknown; reference?: unknown },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const method = raw.method === "flooz" || raw.method === "tmoney" ? raw.method : null;
  if (!method) return { ok: false, error: "Choisissez Flooz ou TMoney." };
  const phone = normalizeTogoPhone(String(raw.phone ?? ""));
  if (!phone.ok) return { ok: false, error: `Numéro utilisé pour payer : ${phone.error}` };
  const suppliedReference = String(raw.reference ?? "").trim().toUpperCase().replace(/\s+/g, "");
  let reference = suppliedReference;
  if (reference) {
    if (!/^[A-Z0-9.\-_/]{4,40}$/.test(reference)) {
      return { ok: false, error: "Référence de transaction invalide (facultative ; 4 à 40 lettres ou chiffres)." };
    }
  } else {
    // Référence interne si le client n'a pas de référence SMS sous la main.
    reference = `AUTO-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
  }
  const [{ pending }] = await db
    .select({ pending: count() })
    .from(payments)
    .where(and(eq(payments.userId, userId), eq(payments.status, "pending")));
  if (pending >= MAX_PENDING_PAYMENTS) {
    return { ok: false, error: "Vous avez déjà des paiements en cours de vérification. Patientez leur validation." };
  }
  const inserted = await db
    .insert(payments)
    .values({ userId, method, payerPhone: phone.national, reference, amount: SUBSCRIPTION_PRICE_FCFA })
    .onConflictDoNothing()
    .returning({ id: payments.id });
  if (!inserted.length) return { ok: false, error: "Cette référence de transaction a déjà été déclarée." };
  await audit(userId, "payment.declared", inserted[0].id, { method, reference });
  try {
    await createUserNotification({
      userId,
      type: "payment_declared",
      title: "Demande d'activation reçue",
      body: `Votre paiement ${method === "flooz" ? "Flooz" : "TMoney"} (${reference}) est en cours de vérification par l'administration.`,
      href: "/abonnement",
      metadata: { paymentId: inserted[0].id },
    });
  } catch {
    /* ne pas bloquer la déclaration */
  }
  return { ok: true };
}
export async function myPayments(userId: string, limit = 10): Promise<Payment[]> {
  return db.select().from(payments).where(eq(payments.userId, userId)).orderBy(desc(payments.createdAt)).limit(limit);
}
