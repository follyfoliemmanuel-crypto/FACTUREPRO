"use server";
import { revalidatePath } from "next/cache";
import { adminOrNull } from "@/lib/auth/session";
import { createCodes, endSubscription, grantMonth, reviewPayment, revokeCode, setUserStatus } from "@/lib/data/admin";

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

export async function createCodesAction(count: number, note: string): Promise<{ ok: boolean; error?: string; codes?: string[] }> {
  const me = await adminOrNull();
  if (!me) return DENIED;
  const r = await createCodes(me.user.id, Number(count), str(note, 120));
  if (r.ok) revalidatePath("/admin/codes");
  return r;
}
