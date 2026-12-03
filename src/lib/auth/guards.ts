import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { dbJson, DbError, type DbContext } from "@/lib/db/server";
import { readSessionUser, type SessionUser } from "./auth";
import { adminMfaStep } from "./mfa-rules";
import { requestContext } from "@/lib/security/auth-log";
import { sessionRef } from "@/lib/security/request-info";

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
 * Session Better Auth + miroir applicatif. Mise en cache pour la durée de la requête.
 * Le rôle et les droits sont TOUJOURS relus en base (app.my_access) :
 * aucun rôle n'est jamais accepté depuis le navigateur ou le cookie.
 */
export const getCurrentUser = cache(async (): Promise<{ user: SessionUser; access: Access; ctx: DbContext } | null> => {
  const user = await readSessionUser();
  if (!user) return null;
  const ctx: DbContext = { userId: user.id, sessionId: user.sessionId };
  // Miroir du compte + première vue d'une session (journalise aussi les connexions
  // Google, qui ne passent pas par les actions serveur de l'application).
  const req = await requestContext();
  await dbJson(ctx, "app.ensure_user_session", [
    user.id, user.email, user.name, await sessionRef(user.sessionId),
    req.ip, req.userAgent, req.browser, req.os, req.device,
  ]);
  const access = await dbJson<Access>(ctx, "app.my_access");
  return { user, access, ctx };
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

/**
 * Admin + 2FA vérifiée sur CETTE session depuis moins de 12 h.
 * À appeler dans CHAQUE page, action et route admin. La base refait le même
 * contrôle (app.require_admin) à partir de app.session_id.
 */
export async function requireAdmin(): Promise<AdminContext> {
  const current = await requireAdminRole();
  const step = adminMfaStep(current.user);
  if (step === "configurer") redirect("/admin/securite/configurer");
  if (step === "verifier") redirect("/admin/securite/verifier");
  return { user: current.user, ctx: current.ctx };
}

/** Variante pour les server actions : renvoie une erreur au lieu de rediriger. */
export async function adminActionContext(): Promise<AdminContext | { error: string }> {
  const current = await getCurrentUser();
  if (!current || current.access.role !== "admin" || current.access.account_status !== "active") {
    return { error: "Action non autorisée." };
  }
  if (adminMfaStep(current.user) !== "ok") return { error: "Double authentification requise : rechargez la page." };
  return { user: current.user, ctx: current.ctx };
}

export function isDbError(e: unknown, kind?: DbError["kind"]): e is DbError {
  return e instanceof DbError && (!kind || e.kind === kind);
}
