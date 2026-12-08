import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/auth-forms";
import { safeNext } from "@/lib/auth/safe-next";
import { googleEnabled } from "@/lib/auth/auth";
import { redirect } from "next/navigation";
import { signedInDestination } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Connexion" };
export const dynamic = "force-dynamic";

/** Message français d'un échec renvoyé par le retour OAuth (?error=...). */
const OAUTH_ERRORS: Record<string, string> = {
  account_not_linked:
    "Cette adresse e-mail possède déjà un compte FACTURE PRO avec mot de passe. Connectez-vous avec votre mot de passe.",
  access_denied: "Connexion Google annulée.",
  state_mismatch: "La connexion Google a expiré. Réessayez.",
  please_restart_the_process: "La connexion Google a expiré. Réessayez.",
  email_not_found: "Google n'a pas transmis d'adresse e-mail. Choisissez un autre compte Google.",
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; reinitialise?: string; error?: string }> }) {
  const params = await searchParams;
  // Session encore valide : pas de nouvelle saisie des identifiants.
  const destination = await signedInDestination(params.next);
  if (destination) redirect(destination);
  const oauthError = params.error
    ? (OAUTH_ERRORS[params.error] ?? "Connexion Google impossible. Réessayez ou utilisez votre mot de passe.")
    : null;
  return (
    <>
      <h1 className="mb-1 font-display text-2xl font-extrabold">Connexion</h1>
      <p className="mb-6 text-sm text-muted-foreground">Accédez à vos devis et factures.</p>
      {params.reinitialise === "1" && (
        <p role="status" className="mb-4 rounded-lg bg-success/10 p-3 text-sm">
          Mot de passe modifié. Connectez-vous avec votre nouveau mot de passe.
        </p>
      )}
      {oauthError && (
        <p role="alert" className="mb-4 rounded-lg bg-destructive/10 p-3 text-sm font-medium text-destructive">
          {oauthError}
        </p>
      )}
      <SignInForm next={safeNext(params.next, "/tableau-de-bord")} google={googleEnabled()} />
    </>
  );
}
