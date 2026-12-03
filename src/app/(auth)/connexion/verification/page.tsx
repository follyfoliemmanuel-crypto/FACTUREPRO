import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CodeForm } from "@/components/admin/mfa-forms";
import { readSessionUser } from "@/lib/auth/auth";

export const metadata: Metadata = { title: "Code de vérification", robots: { index: false } };

/** 2e étape de la connexion par mot de passe d'un compte protégé par la 2FA. */
export default async function SignInTotpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const raw = (await searchParams).next ?? "";
  const next = raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\") ? raw : "/admin";
  if (await readSessionUser()) redirect(next);
  return (
    <>
      <h1 className="mb-1 font-display text-2xl font-extrabold">Code de vérification</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Ouvrez Google Authenticator et saisissez le code à 6 chiffres de FACTURE PRO.
      </p>
      <CodeForm next={next} />
    </>
  );
}
