import "server-only";
import { createNeonAuth } from "@neon/auth/next/server";

/**
 * Neon Auth (Managed Better Auth) — SEUL fichier qui dépend du SDK serveur.
 * Méthodes : e-mail + mot de passe, et Google (OAuth).
 * La 2FA administrateur n'est pas fournie par Neon Auth : elle est gérée par
 * FACTURE PRO (TOTP vérifié dans la base, voir db/migrations/0004).
 */
export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: {
    secret: process.env.NEON_AUTH_COOKIE_SECRET!,
    sameSite: "lax", // nécessaire au retour de Google (redirection inter-sites)
  },
});

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  /** Identifiant de session (jamais le jeton) : sert uniquement à en calculer une empreinte. */
  sessionId: string | null;
}

/** Utilisateur de la session courante (cookie vérifié par Neon Auth), ou null. */
export async function readSessionUser(): Promise<SessionUser | null> {
  const { data, error } = await auth.getSession();
  if (error || !data?.user) return null;
  const u = data.user as { id?: unknown; email?: unknown; name?: unknown };
  if (typeof u.id !== "string" || typeof u.email !== "string") return null;
  const s = (data as { session?: { id?: unknown } }).session;
  return {
    id: u.id,
    email: u.email,
    name: typeof u.name === "string" ? u.name : null,
    sessionId: typeof s?.id === "string" ? s.id : null,
  };
}

/**
 * Réinitialisation du mot de passe (Neon Auth : requestPasswordReset / resetPassword).
 * Le lien envoyé par e-mail expire au bout de 15 minutes (règle Neon Auth).
 */
type ResetApi = {
  requestPasswordReset(o: { email: string; redirectTo: string }): Promise<{ error: unknown }>;
  resetPassword(o: { newPassword: string; token: string }): Promise<{ error: unknown }>;
};

export async function requestPasswordReset(email: string, redirectTo: string): Promise<void> {
  const { error } = await (auth as unknown as ResetApi).requestPasswordReset({ email, redirectTo });
  if (error) throw new Error("Demande de réinitialisation refusée par Neon Auth");
}

export async function resetPassword(token: string, newPassword: string): Promise<boolean> {
  const { error } = await (auth as unknown as ResetApi).resetPassword({ newPassword, token });
  return !error;
}
