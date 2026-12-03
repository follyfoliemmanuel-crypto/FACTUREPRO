import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/auth-forms";
import { googleEnabled } from "@/lib/auth/auth";

export const metadata: Metadata = { title: "Connexion" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; reinitialise?: string }> }) {
  const params = await searchParams;
  const raw = params.next ?? "";
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/tableau-de-bord";
  return (
    <>
      <h1 className="mb-1 font-display text-2xl font-extrabold">Connexion</h1>
      <p className="mb-6 text-sm text-muted-foreground">Accédez à vos devis et factures.</p>
      {params.reinitialise === "1" && (
        <p role="status" className="mb-4 rounded-lg bg-success/10 p-3 text-sm">
          Mot de passe modifié. Connectez-vous avec votre nouveau mot de passe.
        </p>
      )}
      <SignInForm next={next} google={googleEnabled()} />
    </>
  );
}
