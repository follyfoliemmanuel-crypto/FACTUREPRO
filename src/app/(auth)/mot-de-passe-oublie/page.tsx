import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/password-reset-forms";
import { passwordResetEnabled } from "@/lib/auth/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mot de passe oublié" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="mb-1 font-display text-2xl font-extrabold">Mot de passe oublié</h1>
      <p className="mb-6 text-sm text-muted-foreground">Recevez un lien pour choisir un nouveau mot de passe.</p>
      {passwordResetEnabled() ? (
        <ForgotPasswordForm />
      ) : (
        <p role="status" className="rounded-lg bg-secondary p-3 text-sm">
          La réinitialisation par e-mail n&apos;est pas encore activée sur cette installation. Contactez le support
          FACTURE PRO, ou connectez-vous avec Google si votre compte utilise la même adresse.
        </p>
      )}
    </>
  );
}
