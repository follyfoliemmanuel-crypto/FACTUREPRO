import "server-only";
import { and, count, desc, eq, gt, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { activationCodes, auditLog, documents, payments, profiles, session, user } from "@/db/schema";
import { audit } from "./audit";
import { isUuid } from "./clients";
import { extendSubscription, generateCode, hashCode } from "./subscription";

/**
 * Opérations d'administration. `adminId` vient TOUJOURS de requireAdmin()
 * (session + rôle relu en base + 2FA vérifiée) : ces fonctions ne sont jamais
 * appelées sans ce contrôle.
 */

export async function adminStats() {
  const [u] = await db
    .select({
      users: count(),
      active: sql<number>`count(*) filter (where ${profiles.subscriptionEndsAt} > now())::int`,
      disabled: sql<number>`count(*) filter (where ${profiles.status} = 'disabled')::int`,
    })
    .from(profiles);
  const [p] = await db
    .select({
      pending: sql<number>`count(*) filter (where ${payments.status} = 'pending')::int`,
      revenueMonth: sql<number>`coalesce(sum(${payments.amount}) filter (where ${payments.status} = 'approved' and ${payments.reviewedAt} >= date_trunc('month', now())), 0)::int`,
      revenueTotal: sql<number>`coalesce(sum(${payments.amount}) filter (where ${payments.status} = 'approved'), 0)::int`,
    })
    .from(payments);
  const [d] = await db.select({ n: count() }).from(documents);
  const [c] = await db.select({ n: count() }).from(activationCodes).where(eq(activationCodes.status, "active"));
  return {
    users: u.users,
    activeSubscriptions: u.active,
    disabledUsers: u.disabled,
    pendingPayments: p.pending,
    revenueMonth: p.revenueMonth,
    revenueTotal: p.revenueTotal,
    documents: d.n,
    activeCodes: c.n,
  };
}

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
  role: "user" | "admin";
  status: "active" | "disabled";
  subscriptionEndsAt: Date | null;
  companyName: string;
  twoFactorEnabled: boolean | null;
}

export async function listUsers(search = "", limit = 100): Promise<AdminUserRow[]> {
  const q = search.trim().slice(0, 100);
  const where = q
    ? or(ilike(user.email, `%${q.replace(/[%_\\]/g, "\\$&")}%`), ilike(profiles.companyName, `%${q.replace(/[%_\\]/g, "\\$&")}%`))
    : undefined;
  return db
    .select({
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      role: profiles.role,
      status: profiles.status,
      subscriptionEndsAt: profiles.subscriptionEndsAt,
      companyName: profiles.companyName,
      twoFactorEnabled: user.twoFactorEnabled,
    })
    .from(profiles)
    .innerJoin(user, eq(user.id, profiles.userId))
    .where(where)
    .orderBy(desc(user.createdAt))
    .limit(limit);
}

type Result = { ok: true; message: string } | { ok: false; error: string };

/** Désactiver / réactiver un compte. Un admin ne se désactive pas lui-même ni un autre admin. */
export async function setUserStatus(adminId: string, userId: string, status: "active" | "disabled"): Promise<Result> {
  if (userId === adminId) return { ok: false, error: "Vous ne pouvez pas modifier votre propre compte." };
  return db.transaction(async (tx) => {
    const [p] = await tx.select().from(profiles).where(eq(profiles.userId, userId)).for("update");
    if (!p) return { ok: false as const, error: "Compte introuvable." };
    if (p.role === "admin") return { ok: false as const, error: "Un compte administrateur se gère avec npm run admin." };
    await tx.update(profiles).set({ status, updatedAt: sql`now()` }).where(eq(profiles.userId, userId));
    if (status === "disabled") await tx.delete(session).where(eq(session.userId, userId)); // déconnexion immédiate
    await audit(adminId, status === "disabled" ? "user.disabled" : "user.enabled", userId, {}, tx);
    return { ok: true as const, message: status === "disabled" ? "Compte désactivé." : "Compte réactivé." };
  });
}

/** Ajout manuel d'un mois (ex. paiement reçu hors application). */
export async function grantMonth(adminId: string, userId: string): Promise<Result> {
  return db.transaction(async (tx) => {
    const [p] = await tx.select({ id: profiles.userId }).from(profiles).where(eq(profiles.userId, userId)).for("update");
    if (!p) return { ok: false as const, error: "Compte introuvable." };
    const end = await extendSubscription(tx, userId);
    await audit(adminId, "subscription.granted", userId, { ends_at: end.toISOString() }, tx);
    return { ok: true as const, message: `Abonnement prolongé jusqu'au ${end.toLocaleDateString("fr-FR")}.` };
  });
}

export async function endSubscription(adminId: string, userId: string): Promise<Result> {
  const rows = await db
    .update(profiles)
    .set({ subscriptionEndsAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(eq(profiles.userId, userId), gt(profiles.subscriptionEndsAt, sql`now()`)))
    .returning({ id: profiles.userId });
  if (!rows.length) return { ok: false, error: "Aucun abonnement en cours pour ce compte." };
  await audit(adminId, "subscription.ended", userId);
  return { ok: true, message: "Abonnement arrêté." };
}

// --- Paiements -----------------------------------------------------------------

export async function listPayments(status: "pending" | "approved" | "rejected" | "all" = "pending", limit = 100) {
  return db
    .select({
      id: payments.id,
      method: payments.method,
      payerPhone: payments.payerPhone,
      reference: payments.reference,
      amount: payments.amount,
      status: payments.status,
      createdAt: payments.createdAt,
      reviewedAt: payments.reviewedAt,
      reviewNote: payments.reviewNote,
      userId: payments.userId,
      email: user.email,
      companyName: profiles.companyName,
    })
    .from(payments)
    .innerJoin(user, eq(user.id, payments.userId))
    .leftJoin(profiles, eq(profiles.userId, payments.userId))
    .where(status === "all" ? undefined : eq(payments.status, status))
    .orderBy(desc(payments.createdAt))
    .limit(limit);
}

/** Valider un paiement : un seul passage possible (verrou + statut « pending » exigé). */
export async function reviewPayment(
  adminId: string,
  paymentId: string,
  decision: "approved" | "rejected",
  note = "",
): Promise<Result> {
  if (!isUuid(paymentId)) return { ok: false, error: "Paiement introuvable." };
  return db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!p) return { ok: false as const, error: "Paiement introuvable." };
    if (p.status !== "pending") return { ok: false as const, error: "Ce paiement a déjà été traité." };
    await tx
      .update(payments)
      .set({ status: decision, reviewedBy: adminId, reviewedAt: sql`now()`, reviewNote: note.slice(0, 300) || null })
      .where(eq(payments.id, paymentId));
    let message = "Paiement refusé.";
    if (decision === "approved") {
      const end = await extendSubscription(tx, p.userId);
      message = `Paiement validé : abonnement actif jusqu'au ${end.toLocaleDateString("fr-FR")}.`;
    }
    await audit(adminId, `payment.${decision}`, p.id, { user_id: p.userId, reference: p.reference }, tx);
    return { ok: true as const, message };
  });
}

// --- Codes ---------------------------------------------------------------------

export const MAX_CODES_PER_BATCH = 50;

/** Génère des codes : renvoyés UNE seule fois en clair, seule leur empreinte est stockée. */
export async function createCodes(adminId: string, howMany: number, note = ""): Promise<{ ok: true; codes: string[] } | { ok: false; error: string }> {
  const n = Math.floor(howMany);
  if (!Number.isFinite(n) || n < 1 || n > MAX_CODES_PER_BATCH) {
    return { ok: false, error: `Entre 1 et ${MAX_CODES_PER_BATCH} codes à la fois.` };
  }
  const codes = Array.from({ length: n }, generateCode);
  await db.transaction(async (tx) => {
    await tx.insert(activationCodes).values(
      codes.map((c) => ({ codeHash: hashCode(c), hint: c.slice(-4), createdBy: adminId, note: note.slice(0, 120) })),
    );
    await audit(adminId, "codes.created", null, { count: n, note: note.slice(0, 120) }, tx);
  });
  return { ok: true, codes };
}

export async function listCodes(limit = 200) {
  return db
    .select({
      id: activationCodes.id,
      hint: activationCodes.hint,
      status: activationCodes.status,
      note: activationCodes.note,
      createdAt: activationCodes.createdAt,
      usedAt: activationCodes.usedAt,
      usedByEmail: user.email,
    })
    .from(activationCodes)
    .leftJoin(user, eq(user.id, activationCodes.usedBy))
    .orderBy(desc(activationCodes.createdAt))
    .limit(limit);
}

export async function revokeCode(adminId: string, codeId: string): Promise<Result> {
  if (!isUuid(codeId)) return { ok: false, error: "Code introuvable." };
  const rows = await db
    .update(activationCodes)
    .set({ status: "revoked" })
    .where(and(eq(activationCodes.id, codeId), eq(activationCodes.status, "active")))
    .returning({ id: activationCodes.id });
  if (!rows.length) return { ok: false, error: "Code introuvable ou déjà utilisé." };
  await audit(adminId, "code.revoked", codeId);
  return { ok: true, message: "Code révoqué." };
}

// --- Journal -------------------------------------------------------------------

export async function listAudit(limit = 200) {
  return db
    .select({
      id: auditLog.id,
      action: auditLog.action,
      targetId: auditLog.targetId,
      details: auditLog.details,
      createdAt: auditLog.createdAt,
      actorEmail: user.email,
    })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
}
