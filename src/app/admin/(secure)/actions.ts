"use server";
/**
 * Actions administrateur. Triple contrôle :
 *  1. adminActionContext() : session Better Auth + 2FA + rôle admin relu en base ;
 *  2. le jeton 2FA (cookie httpOnly) est transmis à la base ;
 *  3. chaque fonction SQL revérifie rôle + 2FA (app.require_admin) et journalise.
 * Les entrées sont validées ici ET dans la base. Aucune date n'est acceptée :
 * seules des durées bornées (mois) le sont.
 */
import { revalidatePath } from "next/cache";
import { adminActionContext } from "@/lib/auth/guards";
import { dbJson, dbRows, DbError } from "@/lib/db/server";

export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USER_ID = /^[A-Za-z0-9_-]{1,128}$/;

async function run(fn: () => Promise<ActionResult>, paths: string[]): Promise<ActionResult> {
  try {
    const r = await fn();
    if (r.ok) paths.forEach((p) => revalidatePath(p));
    return r;
  } catch (e) {
    if (e instanceof DbError && e.kind === "mfa") return { ok: false, error: "Session 2FA expirée : rechargez la page." };
    if (e instanceof DbError && (e.kind === "forbidden" || e.kind === "auth")) return { ok: false, error: "Action non autorisée." };
    console.error("[admin action]", e);
    return { ok: false, error: "Erreur serveur. Réessayez." };
  }
}

async function ctxOrError() {
  const c = await adminActionContext();
  if ("error" in c) throw new DbError(c.error, "42501", "forbidden");
  return c.ctx;
}

type Db = { ok: boolean; error?: string; already_processed?: boolean; end_date?: string };

export async function validatePaymentAction(paymentId: string): Promise<ActionResult> {
  if (!UUID.test(paymentId)) return { ok: false, error: "Paiement invalide." };
  return run(async () => {
    const r = await dbJson<Db>(await ctxOrError(), "app.admin_validate_payment", [paymentId]);
    return r.ok ? { ok: true, message: "Paiement validé : abonnement activé." } : { ok: false, error: r.error };
  }, ["/admin", "/admin/paiements", "/admin/abonnements"]);
}

export async function rejectPaymentAction(paymentId: string, input: { reason: string }): Promise<ActionResult> {
  if (!UUID.test(paymentId)) return { ok: false, error: "Paiement invalide." };
  const reason = (input?.reason ?? "").trim().slice(0, 300);
  if (!reason) return { ok: false, error: "Le motif du refus est obligatoire." };
  return run(async () => {
    const r = await dbJson<Db>(await ctxOrError(), "app.admin_reject_payment", [paymentId, reason]);
    return r.ok ? { ok: true, message: "Paiement refusé." } : { ok: false, error: r.error };
  }, ["/admin", "/admin/paiements"]);
}

export async function grantSubscriptionAction(userId: string, input: { reason: string; months: number }): Promise<ActionResult> {
  if (!USER_ID.test(userId)) return { ok: false, error: "Utilisateur invalide." };
  const months = Number(input?.months);
  if (!Number.isInteger(months) || months < 1 || months > 12) return { ok: false, error: "Durée invalide." };
  const reason = (input?.reason ?? "").trim().slice(0, 300);
  return run(async () => {
    const r = await dbJson<Db>(await ctxOrError(), "app.admin_grant_subscription", [userId, months, reason]);
    return r.ok ? { ok: true, message: `Abonnement prolongé de ${months} mois.` } : { ok: false, error: r.error };
  }, ["/admin", "/admin/abonnements", `/admin/utilisateurs/${userId}`]);
}

export async function deactivateSubscriptionAction(userId: string, input: { reason: string }): Promise<ActionResult> {
  if (!USER_ID.test(userId)) return { ok: false, error: "Utilisateur invalide." };
  return run(async () => {
    const r = await dbJson<Db>(await ctxOrError(), "app.admin_deactivate_subscription", [userId, (input?.reason ?? "").trim().slice(0, 300)]);
    return r.ok ? { ok: true, message: "Abonnement désactivé." } : { ok: false, error: r.error };
  }, ["/admin", "/admin/abonnements", `/admin/utilisateurs/${userId}`]);
}

export async function setAccountStatusAction(
  userId: string,
  status: "active" | "disabled",
  input: { reason: string },
): Promise<ActionResult> {
  if (!USER_ID.test(userId) || !["active", "disabled"].includes(status)) return { ok: false, error: "Requête invalide." };
  return run(async () => {
    const r = await dbJson<Db>(await ctxOrError(), "app.admin_set_account_status", [
      userId,
      status,
      (input?.reason ?? "").trim().slice(0, 300) || null,
    ]);
    return r.ok
      ? { ok: true, message: status === "disabled" ? "Compte désactivé." : "Compte réactivé." }
      : { ok: false, error: r.error };
  }, ["/admin/utilisateurs", `/admin/utilisateurs/${userId}`]);
}

export async function revokeCodeAction(codeId: string): Promise<ActionResult> {
  if (!UUID.test(codeId)) return { ok: false, error: "Code invalide." };
  return run(async () => {
    const r = await dbJson<Db>(await ctxOrError(), "app.admin_revoke_code", [codeId]);
    return r.ok ? { ok: true, message: "Code révoqué." } : { ok: false, error: r.error };
  }, ["/admin/codes"]);
}

export interface GeneratedCodes {
  ok: boolean;
  error?: string;
  codes?: { code: string; duration_days: number; expires_at: string }[];
}

/** Les codes en clair ne transitent qu'ici, une seule fois, vers l'écran de l'admin. */
export async function generateCodesAction(_: GeneratedCodes, formData: FormData): Promise<GeneratedCodes> {
  const count = Number(formData.get("count"));
  const duration = Number(formData.get("duration"));
  const validity = Number(formData.get("validity"));
  const note = String(formData.get("note") ?? "").trim().slice(0, 120);
  if (!Number.isInteger(count) || count < 1 || count > 20) return { ok: false, error: "Nombre de codes : 1 à 20." };
  if (![30, 60, 90, 180, 365].includes(duration)) return { ok: false, error: "Durée invalide." };
  if (!Number.isInteger(validity) || validity < 1 || validity > 365) return { ok: false, error: "Validité : 1 à 365 jours." };
  try {
    const rows = await dbRows<{ code: string; duration_days: number; expires_at: string }>(
      await ctxOrError(),
      "app.admin_generate_codes",
      [count, duration, validity, note || null],
    );
    revalidatePath("/admin/codes");
    return { ok: true, codes: rows };
  } catch (e) {
    if (e instanceof DbError && e.kind === "mfa") return { ok: false, error: "Session 2FA expirée : rechargez la page." };
    console.error("[admin codes]", e);
    return { ok: false, error: "Génération impossible." };
  }
}

export async function ackAlertAction(alertId: number): Promise<ActionResult> {
  if (!Number.isInteger(alertId) || alertId < 1) return { ok: false, error: "Alerte invalide." };
  return run(async () => {
    const r = await dbJson<Db>(await ctxOrError(), "app.admin_ack_alert", [alertId]);
    return r.ok ? { ok: true, message: "Alerte marquée comme traitée." } : { ok: false, error: r.error };
  }, ["/admin", "/admin/connexions"]);
}

export async function liftLockoutAction(lockId: number): Promise<ActionResult> {
  if (!Number.isInteger(lockId) || lockId < 1) return { ok: false, error: "Blocage invalide." };
  return run(async () => {
    const r = await dbJson<Db>(await ctxOrError(), "app.admin_lift_lockout", [lockId]);
    return r.ok ? { ok: true, message: "Blocage levé." } : { ok: false, error: r.error };
  }, ["/admin/connexions"]);
}
