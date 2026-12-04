import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";
import { googleEnabled, passwordResetEnabled } from "@/lib/auth/auth";

export const metadata: Metadata = { title: "Mot de passe oublié" };
export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="mb-1 font-display text-2xl font-extrabold">Mot de passe oublié</h1>
      <p className="mb-6 text-sm text-muted-foreground">Recevez un lien pour choisir un nouveau mot de passe.</p>
      {passwordResetEnabled() ? (
        <ForgotPasswordForm />
      ) : (
        <div className="space-y-4">
          <p role="status" className="rounded-lg bg-secondary p-3 text-sm">
            La réinitialisation par e-mail n&apos;est pas encore activée. Contactez le support FACTURE PRO
            {googleEnabled() ? ", ou connectez-vous avec Google si votre compte utilise la même adresse" : ""}.
          </p>
          <Link href="/connexion" className="block text-center text-sm font-semibold text-primary hover:underline">
            Retour à la connexion
          </Link>
        </div>
      )}
    </>
  );
}
