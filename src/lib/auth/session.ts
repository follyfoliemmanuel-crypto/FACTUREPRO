import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "./auth";
import { adminMfaStep } from "./mfa-rules";
import { safeNext } from "./safe-next";
import { ensureProfile, hasAccess, type Profile } from "@/lib/data/profile";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  /** Identifiant de session (jamais le jeton). */
  sessionId: string;
  twoFactorEnabled: boolean;
  /** Dernier code TOTP validé sur CETTE session (null si jamais). */
  mfaVerifiedAt: Date | null;
}

export interface Current {
  user: SessionUser;
  profile: Profile;
  access: boolean;
}

/**
 * Session Better Auth (cookie vérifié en base) + profil relu en base.
 * Le rôle, le statut et l'abonnement ne viennent JAMAIS du navigateur.
 * Mis en cache pour la durée d'une requête.
 */
export const getCurrent = cache(async (): Promise<Current | null> => {
  let data: Awaited<ReturnType<typeof auth.api.getSession>>;
  try {
    // Lecture seule : la prolongation passe par /api/auth/get-session, qui peut
    // réécrire le cookie en même temps que la base (voir auth.ts, session).
    data = await auth.api.getSession({ headers: await headers(), query: { disableRefresh: true } });
  } catch (error) {
    // Une panne temporaire de vérification n'est PAS une session expirée :
    // on ne redirige pas vers /connexion si Better Auth n'a pas pu lire la session.
    console.error("[auth] vérification de session impossible", error);
    throw error;
  }
  if (!data?.user || !data.session) return null;
  const s = data.session as typeof data.session & { mfaVerifiedAt?: Date | string | null };
  const u = data.user as typeof data.user & { twoFactorEnabled?: boolean | null };
  const user: SessionUser = {
    id: u.id,
    email: u.email,
    name: u.name ?? "",
    sessionId: s.id,
    twoFactorEnabled: u.twoFactorEnabled === true,
    mfaVerifiedAt: s.mfaVerifiedAt ? new Date(s.mfaVerifiedAt) : null,
  };
  const profile = await ensureProfile(user.id);
  return { user, profile, access: hasAccess(profile) };
});

/**
 * Pour les pages publiques (accueil, connexion) : la session si elle est valide,
 * null uniquement si la session est absente. Une panne temporaire de vérification
 * n'est PAS convertie en session expirée ni en redirection vers /connexion.
 */
export async function currentOrNull(): Promise<Current | null> {
  return getCurrent();
}

/**
 * Où envoyer un utilisateur déjà connecté qui arrive sur une page publique
 * (accueil, connexion) : null s'il doit rester sur la page (pas de session
 * valide, ou compte désactivé, qui a sa propre page).
 */
export async function signedInDestination(next?: string | null): Promise<string | null> {
  const current = await currentOrNull();
  if (!current || current.profile.status !== "active") return null;
  const isAdmin = current.profile.role === "admin";
  const home = isAdmin ? "/admin" : "/tableau-de-bord";
  const wanted = safeNext(next, home);
  // Un compte client ne doit pas être renvoyé vers l'administration (404).
  return !isAdmin && (wanted === "/admin" || wanted.startsWith("/admin/")) ? home : wanted;
}

/** Connecté avec un compte actif. */
export async function requireUser(next = "/tableau-de-bord"): Promise<Current> {
  const current = await getCurrent();
  if (!current) redirect(`/connexion?next=${encodeURIComponent(next)}`);
  if (current.profile.status !== "active") redirect("/compte-desactive");
  return current;
}

/** Connecté + abonnement en cours (les administrateurs sont exemptés). */
export async function requireAccess(next = "/tableau-de-bord"): Promise<Current> {
  const current = await requireUser(next);
  if (!current.access) redirect("/abonnement");
  return current;
}

/** Rôle admin vérifié en base, sans exiger la 2FA (pages d'enrôlement / vérification). */
export async function requireAdminRole(): Promise<Current> {
  const current = await requireUser("/admin");
  // Un non-admin reçoit une 404 : l'existence de l'espace n'est pas révélée.
  if (current.profile.role !== "admin") notFound();
  return current;
}

/**
 * Admin + 2FA vérifiée sur CETTE session depuis moins de 12 h.
 * À appeler dans CHAQUE page et action admin.
 */
export async function requireAdmin(): Promise<Current> {
  const current = await requireAdminRole();
  const step = adminMfaStep(current.user);
  if (step === "configurer") redirect("/admin/securite/configurer");
  if (step === "verifier") redirect("/admin/securite/verifier");
  return current;
}

/** Variante pour les actions serveur : renvoie null au lieu de rediriger. */
export async function adminOrNull(): Promise<Current | null> {
  const current = await getCurrent();
  if (!current || current.profile.role !== "admin" || current.profile.status !== "active") return null;
  return adminMfaStep(current.user) === "ok" ? current : null;
}

/** Variante pour les actions de l'espace client. */
export async function userWithAccessOrNull(): Promise<Current | null> {
  const current = await getCurrent();
  if (!current || current.profile.status !== "active" || !current.access) return null;
  return current;
}
