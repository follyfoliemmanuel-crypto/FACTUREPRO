"use server";
import { revalidatePath } from "next/cache";
import { adminOrNull } from "@/lib/auth/session";
import { assignCodeToUser, createCodes, endSubscription, grantMonth, prepareCodeWhatsAppSend, reviewPayment, revokeCode, sendCodeByEmail, sendCodeInAppNotification, setUserStatus } from "@/lib/data/admin";
import { listAdminNotifications, markAdminNotificationRead, markAllAdminNotificationsRead } from "@/lib/data/notifications";

/**
 * Actions d'administration : session + rôle admin relu en base + 2FA vérifiée
 * sur cette session (adminOrNull) à CHAQUE appel. Les identifiants reçus du
 * navigateur désignent seulement la cible ; ils sont validés côté serveur.
 */
export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

const DENIED: ActionResult = { ok: false, error: "Session admin expirée : rechargez la page." };
const str = (v: unknown, max = 100) => (typeof v === "string" ? v.slice(0, max) : "");

async function run(fn: (adminId: string) => Promise<{ ok: true; message: string } | { ok: false; error: string }>, path: string) {
  const me = await adminOrNull();
  if (!me) return DENIED;
  const r = await fn(me.user.id);
  if (r.ok) revalidatePath(path);
  return r;
}

export async function approvePaymentAction(id: string): Promise<ActionResult> {
  return run((admin) => reviewPayment(admin, str(id), "approved"), "/admin");
}

export async function rejectPaymentAction(id: string, reason: string): Promise<ActionResult> {
  if (!str(reason, 300).trim()) return { ok: false, error: "Le motif est obligatoire." };
  return run((admin) => reviewPayment(admin, str(id), "rejected", str(reason, 300).trim()), "/admin");
}

export async function setUserStatusAction(userId: string, status: "active" | "disabled"): Promise<ActionResult> {
  if (status !== "active" && status !== "disabled") return { ok: false, error: "Statut invalide." };
  return run((admin) => setUserStatus(admin, str(userId, 128), status), "/admin/utilisateurs");
}

export async function grantMonthAction(userId: string): Promise<ActionResult> {
  return run((admin) => grantMonth(admin, str(userId, 128)), "/admin/utilisateurs");
}

export async function endSubscriptionAction(userId: string): Promise<ActionResult> {
  return run((admin) => endSubscription(admin, str(userId, 128)), "/admin/utilisateurs");
}

export async function revokeCodeAction(id: string): Promise<ActionResult> {
  return run((admin) => revokeCode(admin, str(id)), "/admin/codes");
}

export async function assignCodeToUserAction(codeId: string, userId: string): Promise<ActionResult> {
  return run((admin) => assignCodeToUser(admin, str(codeId), userId ? str(userId, 128) : null), "/admin/codes");
}

export async function sendCodeInAppAction(codeId: string): Promise<ActionResult> {
  return run((admin) => sendCodeInAppNotification(admin, str(codeId)), "/admin/codes");
}

export async function sendCodeByEmailAction(codeId: string): Promise<ActionResult> {
  return run((admin) => sendCodeByEmail(admin, str(codeId)), "/admin/codes");
}

export async function sendCodeWhatsAppAction(codeId: string): Promise<{ ok: boolean; error?: string; whatsappUrl?: string; message?: string }> {
  const me = await adminOrNull();
  if (!me) return DENIED;
  const r = await prepareCodeWhatsAppSend(me.user.id, str(codeId));
  if (r.ok) revalidatePath("/admin/codes");
  return r;
}

export async function createCodesAction(count: number, note: string, assignedToUserId?: string, expiresInDays?: number): Promise<{ ok: boolean; error?: string; codes?: string[] }> {
  const me = await adminOrNull();
  if (!me) return DENIED;
  const r = await createCodes(me.user.id, Number(count), str(note, 120), {
    assignedToUserId: assignedToUserId ? str(assignedToUserId, 128) : null,
    expiresInDays: expiresInDays && Number.isFinite(expiresInDays) ? Number(expiresInDays) : null,
  });
  if (r.ok) revalidatePath("/admin/codes");
  return r;
}

export async function getAdminNotificationsAction() {
  const me = await adminOrNull();
  if (!me) return { items: [], unread: 0 };
  const [items, unread] = await Promise.all([
    listAdminNotifications(me.user.id, 40),
    (async () => {
      const { countUnreadAdminNotifications } = await import("@/lib/data/notifications");
      return countUnreadAdminNotifications(me.user.id);
    })(),
  ]);
  return {
    items: items.map((n) => ({
      ...n,
      createdAt: n.createdAt instanceof Date ? n.createdAt.toISOString() : String(n.createdAt),
      readAt: n.readAt instanceof Date ? n.readAt.toISOString() : n.readAt ? String(n.readAt) : null,
    })),
    unread,
  };
}

export async function markAdminNotificationReadAction(id: string) {
  const me = await adminOrNull();
  if (!me) return { ok: false };
  await markAdminNotificationRead(me.user.id, str(id));
  return { ok: true };
}

export async function markAllAdminNotificationsReadAction() {
  const me = await adminOrNull();
  if (!me) return { ok: false };
  await markAllAdminNotificationsRead(me.user.id);
  return { ok: true };
}
