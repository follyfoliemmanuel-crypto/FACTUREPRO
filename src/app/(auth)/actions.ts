"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";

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
