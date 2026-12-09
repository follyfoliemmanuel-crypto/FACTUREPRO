import "server-only";
import { and, count, desc, eq, gt, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { activationCodes, activationCodeSends, auditLog, documents, payments, profiles, session, user } from "@/db/schema";
import { audit } from "./audit";
import { isUuid } from "./clients";
import { decryptActivationCode, encryptActivationCode, extendSubscription, generateCode, hashCode } from "./subscription";
import { createUserNotification, createAdminNotification } from "./notifications";
import { sendActivationCodeEmail } from "@/lib/auth/email";
import { normalizeTogoPhone } from "@/lib/phone";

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
  const res = await db.transaction(async (tx) => {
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
    return { ok: true as const, message, decision, userId: p.userId, amount: p.amount, method: p.method, ref: p.reference, paymentId: p.id };
  });
  if (!res.ok) return res;
  try {
    if (res.decision === "approved") {
      await createAdminNotification({
        type: "payment_approved",
        title: "Nouveau paiement confirmé",
        body: `Paiement ${res.amount} FCFA (${res.method}) confirmé.`,
        href: `/admin/paiements/${res.paymentId}`,
        metadata: { paymentId: res.paymentId, userId: res.userId, amount: res.amount },
      });
      await createUserNotification({
        userId: res.userId,
        type: "payment_approved",
        title: "Votre paiement a été validé",
        body: res.message,
        href: "/abonnement",
        metadata: { paymentId: res.paymentId, amount: res.amount },
      });
    } else {
      await createAdminNotification({
        type: "payment_rejected",
        title: "Paiement refusé",
        body: `Un paiement (${res.amount} FCFA, réf. ${res.ref}) a été refusé.`,
        href: `/admin/paiements/${res.paymentId}`,
        metadata: { paymentId: res.paymentId, userId: res.userId },
      });
      await createUserNotification({
        userId: res.userId,
        type: "payment_rejected",
        title: "Votre paiement n'a pas été validé",
        body: note ? `Motif : ${note}` : "Votre déclaration de paiement a été refusée. Vérifiez la référence puis déclarez à nouveau, ou contactez le support.",
        href: "/abonnement",
        metadata: { paymentId: res.paymentId },
      });
    }
  } catch {
    /* ignore */
  }
  return { ok: true, message: res.message };
}

// --- Codes ---------------------------------------------------------------------

export const MAX_CODES_PER_BATCH = 50;

const isUserId = (v: unknown): v is string => typeof v === "string" && /^[a-zA-Z0-9_-]{8,128}$/.test(v.trim());

/** Génère des codes : renvoyés UNE seule fois en clair, seule leur empreinte est stockée. */
export async function createCodes(
  adminId: string,
  howMany: number,
  note = "",
  opts?: { assignedToUserId?: string | null; expiresInDays?: number | null },
): Promise<{ ok: true; codes: string[] } | { ok: false; error: string }> {
  const n = Math.floor(howMany);
  if (!Number.isFinite(n) || n < 1 || n > MAX_CODES_PER_BATCH) {
    return { ok: false, error: `Entre 1 et ${MAX_CODES_PER_BATCH} codes à la fois.` };
  }
  const rawUserId = opts?.assignedToUserId?.trim() || null;
  let assignedToUserId: string | null = null;
  if (rawUserId) {
    if (!isUserId(rawUserId)) return { ok: false, error: "Utilisateur cible invalide." };
    const [exists] = await db.select({ id: user.id }).from(user).where(eq(user.id, rawUserId));
    if (!exists) return { ok: false, error: "Utilisateur cible introuvable." };
    assignedToUserId = exists.id;
  }
  const expiresInDays = opts?.expiresInDays && Number.isFinite(opts.expiresInDays) ? Math.max(1, Math.min(365, Math.floor(opts.expiresInDays))) : null;
  const expiresAt = expiresInDays ? new Date(Date.now() + expiresInDays * 86400000) : null;
  const codes = Array.from({ length: n }, generateCode);
  await db.transaction(async (tx) => {
    await tx.insert(activationCodes).values(
      codes.map((c) => ({
        codeHash: hashCode(c),
        codeEncrypted: encryptActivationCode(c),
        hint: c.slice(-4),
        createdBy: adminId,
        note: note.slice(0, 120),
        assignedToUserId,
        expiresAt,
      })),
    );
    await audit(adminId, "codes.created", null, { count: n, note: note.slice(0, 120), assignedToUserId, expiresInDays }, tx);
  });
  if (assignedToUserId) {
    try {
      await createUserNotification({
        userId: assignedToUserId,
        type: "activation_code",
        title: "Votre code d'activation est disponible !",
        body: "Un code d'activation a été attribué à votre compte. Ouvrez la page Activation pour le copier et activer votre abonnement.",
        href: "/activation",
      });
    } catch {
      /* ne pas bloquer la création */
    }
  }
  await createAdminNotification({
    type: "codes_created",
    title: "Nouveaux codes d'activation générés",
    body: `${n} code(s) généré(s)${assignedToUserId ? " (assigné(s) à un utilisateur)" : ""}.`,
    href: "/admin/codes",
    metadata: { count: n, assignedToUserId },
  });
  return { ok: true, codes };
}

export async function listCodes(limit = 200) {
  const rows = await db
    .select({
      id: activationCodes.id,
      hint: activationCodes.hint,
      status: activationCodes.status,
      note: activationCodes.note,
      createdAt: activationCodes.createdAt,
      usedAt: activationCodes.usedAt,
      expiresAt: activationCodes.expiresAt,
      assignedToUserId: activationCodes.assignedToUserId,
      lastSentAt: activationCodes.lastSentAt,
      lastSentChannel: activationCodes.lastSentChannel,
      hasEncrypted: sql<boolean>`${activationCodes.codeEncrypted} is not null`,
      usedByEmail: user.email,
    })
    .from(activationCodes)
    .leftJoin(user, eq(user.id, activationCodes.usedBy))
    .orderBy(desc(activationCodes.createdAt))
    .limit(limit);

  const assignedIds = Array.from(new Set(rows.map((r) => r.assignedToUserId).filter((v): v is string => Boolean(v))));
  const assignedMap = new Map<string, { email: string; name: string; phone: string }>();
  if (assignedIds.length > 0) {
    const users = await db
      .select({ id: user.id, email: user.email, name: user.name, phone: profiles.phone })
      .from(user)
      .leftJoin(profiles, eq(profiles.userId, user.id))
      .where(inArray(user.id, assignedIds));
    for (const u of users) assignedMap.set(u.id, { email: u.email, name: u.name, phone: u.phone ?? "" });
  }

  return rows.map((r) => {
    const assigned = r.assignedToUserId ? assignedMap.get(r.assignedToUserId) : undefined;
    return {
      ...r,
      assignedToEmail: assigned?.email ?? null,
      assignedToName: assigned?.name ?? null,
      assignedToPhone: assigned?.phone ?? null,
    };
  });
}

export async function revokeCode(adminId: string, codeId: string): Promise<Result> {
  if (!isUuid(codeId)) return { ok: false, error: "Code introuvable." };
  const rows = await db
    .update(activationCodes)
    .set({ status: "revoked", codeEncrypted: null })
    .where(and(eq(activationCodes.id, codeId), eq(activationCodes.status, "active")))
    .returning({ id: activationCodes.id });
  if (!rows.length) return { ok: false, error: "Code introuvable ou déjà utilisé." };
  await audit(adminId, "code.revoked", codeId);
  await createAdminNotification({
    type: "code_revoked",
    title: "Code d'activation révoqué",
    body: "Un code d'activation a été révoqué.",
    href: "/admin/codes",
    metadata: { codeId },
  });
  return { ok: true, message: "Code révoqué." };
}

export async function assignCodeToUser(adminId: string, codeId: string, userId: string | null): Promise<Result> {
  if (!isUuid(codeId)) return { ok: false, error: "Code introuvable." };
  const targetUserId = userId?.trim() || null;
  if (targetUserId) {
    if (!isUserId(targetUserId)) return { ok: false, error: "Utilisateur invalide." };
    const [exists] = await db.select({ id: user.id }).from(user).where(eq(user.id, targetUserId));
    if (!exists) return { ok: false, error: "Utilisateur introuvable." };
  }
  const rows = await db
    .update(activationCodes)
    .set({ assignedToUserId: targetUserId })
    .where(and(eq(activationCodes.id, codeId), eq(activationCodes.status, "active")))
    .returning({ id: activationCodes.id });
  if (!rows.length) return { ok: false, error: "Code introuvable ou non actif." };
  await audit(adminId, "code.assigned", codeId, { userId });
  return { ok: true, message: userId ? "Code assigné à l'utilisateur." : "Assignation retirée." };
}

export async function sendCodeInAppNotification(adminId: string, codeId: string): Promise<Result> {
  if (!isUuid(codeId)) return { ok: false, error: "Code introuvable." };
  const [code] = await db
    .select({ id: activationCodes.id, assignedToUserId: activationCodes.assignedToUserId, status: activationCodes.status })
    .from(activationCodes)
    .where(eq(activationCodes.id, codeId));
  if (!code) return { ok: false, error: "Code introuvable." };
  if (code.status !== "active") return { ok: false, error: "Ce code n'est plus actif." };
  if (!code.assignedToUserId) return { ok: false, error: "Aucun utilisateur assigné à ce code." };
  // Créer notification in-app pour le client
  await createUserNotification({
    userId: code.assignedToUserId,
    type: "activation_code",
    title: "Votre code d'activation est disponible !",
    body: "L'administration FACTURE PRO vous a envoyé un code d'activation. Consultez votre espace d'activation pour continuer.",
    href: "/activation",
    metadata: { codeId },
  });
  await db
    .update(activationCodes)
    .set({ lastSentAt: sql`now()`, lastSentChannel: "manual" })
    .where(eq(activationCodes.id, codeId));
  await db.insert(activationCodeSends).values({
    codeId,
    adminId,
    channel: "manual",
    status: "sent",
    errorMessage: "",
    recipient: code.assignedToUserId,
  });
  await audit(adminId, "code.sent_inapp", codeId, { userId: code.assignedToUserId });
  await createAdminNotification({
    type: "code_sent",
    title: "Code d'activation envoyé (dans l'app)",
    body: "Une notification a été envoyée au client dans son espace.",
    href: "/admin/codes",
    metadata: { codeId, userId: code.assignedToUserId },
  });
  return { ok: true, message: "Notification envoyée au client dans son espace." };
}

export async function sendCodeByEmail(adminId: string, codeId: string): Promise<Result> {
  if (!isUuid(codeId)) return { ok: false, error: "Code introuvable." };
  const [code] = await db
    .select({
      id: activationCodes.id,
      assignedToUserId: activationCodes.assignedToUserId,
      status: activationCodes.status,
      expiresAt: activationCodes.expiresAt,
      codeEncrypted: activationCodes.codeEncrypted,
    })
    .from(activationCodes)
    .where(eq(activationCodes.id, codeId));
  if (!code) return { ok: false, error: "Code introuvable." };
  if (code.status !== "active") return { ok: false, error: "Ce code n'est plus actif." };
  if (code.expiresAt && code.expiresAt.getTime() < Date.now()) return { ok: false, error: "Ce code a expiré." };
  if (!code.assignedToUserId) return { ok: false, error: "Associez d'abord un client à ce code." };

  const plainCode = decryptActivationCode(code.codeEncrypted);
  if (!plainCode) {
    return { ok: false, error: "Ce code a été créé avant l'envoi automatique et ne peut plus être relu. Générez un nouveau code." };
  }

  const [target] = await db.select({ email: user.email }).from(user).where(eq(user.id, code.assignedToUserId));
  if (!target?.email) return { ok: false, error: "Adresse e-mail du client introuvable." };

  const mail = await sendActivationCodeEmail(target.email, plainCode, code.expiresAt);
  await db.insert(activationCodeSends).values({
    codeId,
    adminId,
    channel: "email",
    status: mail.ok ? "sent" : "failed",
    errorMessage: mail.ok ? "" : mail.error,
    recipient: target.email,
  });

  if (!mail.ok) {
    await audit(adminId, "code.email_failed", codeId, { userId: code.assignedToUserId });
    return { ok: false, error: mail.error };
  }

  await db
    .update(activationCodes)
    .set({ lastSentAt: sql`now()`, lastSentChannel: "email" })
    .where(eq(activationCodes.id, codeId));
  await createUserNotification({
    userId: code.assignedToUserId,
    type: "activation_code",
    title: "Votre code d'activation a été envoyé par e-mail",
    body: "Consultez votre boîte mail ou votre espace Activation pour copier le code.",
    href: "/activation",
    metadata: { codeId },
  });
  await audit(adminId, "code.sent_email", codeId, { userId: code.assignedToUserId });
  return { ok: true, message: `Code envoyé par e-mail à ${target.email}.` };
}

export async function prepareCodeWhatsAppSend(
  adminId: string,
  codeId: string,
): Promise<{ ok: true; whatsappUrl: string; message: string } | { ok: false; error: string }> {
  if (!isUuid(codeId)) return { ok: false, error: "Code introuvable." };
  const [code] = await db
    .select({
      id: activationCodes.id,
      assignedToUserId: activationCodes.assignedToUserId,
      status: activationCodes.status,
      expiresAt: activationCodes.expiresAt,
      codeEncrypted: activationCodes.codeEncrypted,
    })
    .from(activationCodes)
    .where(eq(activationCodes.id, codeId));
  if (!code) return { ok: false, error: "Code introuvable." };
  if (code.status !== "active") return { ok: false, error: "Ce code n'est plus actif." };
  if (code.expiresAt && code.expiresAt.getTime() < Date.now()) return { ok: false, error: "Ce code a expiré." };

  const plainCode = decryptActivationCode(code.codeEncrypted);
  if (!plainCode) {
    return { ok: false, error: "Ce code a été créé avant l'envoi automatique et ne peut plus être relu. Générez un nouveau code." };
  }

  let phoneWa = "";
  let recipient = "whatsapp-manual";
  if (code.assignedToUserId) {
    const [p] = await db.select({ phone: profiles.phone }).from(profiles).where(eq(profiles.userId, code.assignedToUserId));
    if (p?.phone) {
      const norm = normalizeTogoPhone(p.phone);
      if (norm.ok) {
        phoneWa = norm.international.replace(/^\+/, "");
        recipient = phoneWa;
      }
    }
  }

  const validity = code.expiresAt ? `Valable jusqu'au ${code.expiresAt.toLocaleDateString("fr-FR")}.` : "Durée : 30 jours après activation.";
  const text = `Bonjour,\n\nVoici votre code d'activation FACTURE PRO :\n${plainCode}\n\n${validity}\nSaisissez-le dans votre espace : Menu → Activation.\n\nFACTURE PRO`;
  const whatsappUrl = phoneWa
    ? `https://wa.me/${phoneWa}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;

  await db
    .update(activationCodes)
    .set({ lastSentAt: sql`now()`, lastSentChannel: "whatsapp" })
    .where(eq(activationCodes.id, codeId));
  await db.insert(activationCodeSends).values({
    codeId,
    adminId,
    channel: "whatsapp",
    status: "sent",
    errorMessage: "",
    recipient,
  });
  if (code.assignedToUserId) {
    await createUserNotification({
      userId: code.assignedToUserId,
      type: "activation_code",
      title: "Votre code d'activation est prêt",
      body: "Votre code vous a été transmis sur WhatsApp et est aussi disponible sur la page Activation.",
      href: "/activation",
      metadata: { codeId },
    });
  }
  await audit(adminId, "code.sent_whatsapp", codeId, { userId: code.assignedToUserId });
  return { ok: true, whatsappUrl, message: "Lien WhatsApp prêt." };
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
