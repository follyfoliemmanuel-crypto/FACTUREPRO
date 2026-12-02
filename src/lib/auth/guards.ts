import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { dbJson, DbError, type DbContext } from "@/lib/db/server";
import { readSessionUser, type SessionUser } from "./neon";
import { requestContext } from "@/lib/security/auth-log";
import { sessionRef } from "@/lib/security/request-info";

export const ADMIN_MFA_COOKIE = "fp_admin_mfa";

export interface Access {
  authenticated: boolean;
  user_id?: string;
  role?: "user" | "admin";
  account_status?: "active" | "disabled";
  subscription_state?: "pending" | "active" | "expired" | "disabled";
  subscription_end?: string | null;
  has_access?: boolean;
}

/**
 * Session + miroir applicatif. Mise en cache pour la durée de la requête.
 * Le rôle et les droits sont TOUJOURS relus en base (app.my_access) :
 * aucun rôle n'est jamais accepté depuis le navigateur ou le cookie.
 */
export const getCurrentUser = cache(async (): Promise<{ user: SessionUser; access: Access } | null> => {
  const user = await readSessionUser();
  if (!user) return null;
  const ctx: DbContext = { userId: user.id };
  // Miroir du compte + première vue d'une session (journalise les connexions Google,
  // qui ne passent pas par les actions serveur de l'application).
  const req = await requestContext();
  await dbJson(ctx, "app.ensure_user_session", [
    user.id, user.email, user.name, await sessionRef(user.sessionId),
    req.ip, req.userAgent, req.browser, req.os, req.device,
  ]);
  const access = await dbJson<Access>(ctx, "app.my_access");
  return { user, access };
});

/** Espace client : connecté et compte actif. */
export async function requireUser(next = "/tableau-de-bord") {
  const current = await getCurrentUser();
  if (!current) redirect(`/connexion?next=${encodeURIComponent(next)}`);
  if (current.access.account_status !== "active") redirect("/compte-desactive");
  return current;
}

/** Espace client avec abonnement actif (ou administrateur, exempté). */
export async function requireAccess(next = "/tableau-de-bord") {
  const current = await requireUser(next);
  if (!current.access.has_access) redirect("/abonnement");
  return current;
}

/** Rôle admin vérifié en base, sans exiger la 2FA (pages d'enrôlement/vérification). */
export async function requireAdminRole() {
  const current = await getCurrentUser();
  if (!current) redirect("/connexion?next=/admin");
  if (current.access.account_status !== "active") redirect("/compte-desactive");
  // Un non-admin reçoit une 404 : l'existence de l'espace n'est pas révélée.
  if (current.access.role !== "admin") notFound();
  return current;
}

export interface AdminContext {
  user: SessionUser;
  ctx: DbContext;
}

/** Admin + session 2FA valide. À appeler dans CHAQUE page, action et route admin. */
export async function requireAdmin(): Promise<AdminContext> {
  const current = await requireAdminRole();
  const mfaToken = (await cookies()).get(ADMIN_MFA_COOKIE)?.value ?? null;
  const ctx: DbContext = { userId: current.user.id, mfaToken };
  const state = await dbJson<{ enrolled: boolean; session_valid: boolean }>(ctx, "app.admin_mfa_state");
  if (!state.enrolled) redirect("/admin/securite/configurer");
  if (!state.session_valid) redirect("/admin/securite/verifier");
  return { user: current.user, ctx };
}

/** Variante pour les server actions : renvoie une erreur au lieu de rediriger. */
export async function adminActionContext(): Promise<AdminContext | { error: string }> {
  const current = await getCurrentUser();
  if (!current || current.access.role !== "admin" || current.access.account_status !== "active") {
    return { error: "Action non autorisée." };
  }
  const mfaToken = (await cookies()).get(ADMIN_MFA_COOKIE)?.value ?? null;
  return { user: current.user, ctx: { userId: current.user.id, mfaToken } };
}

export function isDbError(e: unknown, kind?: DbError["kind"]): e is DbError {
  return e instanceof DbError && (!kind || e.kind === kind);
}
