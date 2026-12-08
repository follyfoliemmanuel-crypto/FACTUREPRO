"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth/auth";
import { currentOrNull } from "@/lib/auth/session";
import { pool } from "@/db";

/** Supprime un ancien cookie Better Auth "dont_remember" pour forcer une session persistante. */
export async function preparePersistentSession() {
  const store = await cookies();
  for (const name of ["better-auth.dont_remember", "__Secure-better-auth.dont_remember"]) {
    store.delete(name);
  }
  return { ok: true };
}

/** Déconnexion : supprime la session en base (et donc sa validation 2FA admin). */
export async function signOut() {
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  redirect("/connexion");
}

/**
 * Révocation des sessions, côté serveur (les routes Better Auth correspondantes
 * restent fermées au navigateur : src/lib/auth/http-allowlist.ts).
 * Le jeton d'une session n'est jamais envoyé au navigateur : on le relit en base,
 * uniquement parmi les sessions du compte connecté.
 */
export async function revokeOtherSessionsAction(): Promise<{ ok: boolean; error?: string }> {
  const current = await currentOrNull();
  if (!current) return { ok: false, error: "Session expirée : reconnectez-vous." };
  try {
    await auth.api.revokeOtherSessions({ headers: await headers() });
  } catch {
    return { ok: false, error: "Action impossible. Rechargez la page et réessayez." };
  }
  revalidatePath("/parametres");
  revalidatePath("/admin/parametres");
  return { ok: true };
}

export async function revokeSessionAction(sessionId: string): Promise<{ ok: boolean; error?: string }> {
  const current = await currentOrNull();
  if (!current) return { ok: false, error: "Session expirée : reconnectez-vous." };
  const id = String(sessionId ?? "").slice(0, 200);
  if (!id) return { ok: false, error: "Session introuvable." };
  if (id === current.user.sessionId) {
    return { ok: false, error: "Pour cet appareil, utilisez « Se déconnecter »." };
  }
  const { rows } = await pool.query<{ token: string }>(
    "select token from auth.session where id = $1 and user_id = $2 limit 1",
    [id, current.user.id],
  );
  if (!rows[0]) return { ok: false, error: "Session introuvable ou déjà fermée." };
  try {
    await auth.api.revokeSession({ headers: await headers(), body: { token: rows[0].token } });
  } catch {
    return { ok: false, error: "Action impossible. Rechargez la page et réessayez." };
  }
  revalidatePath("/parametres");
  revalidatePath("/admin/parametres");
  return { ok: true };
}
