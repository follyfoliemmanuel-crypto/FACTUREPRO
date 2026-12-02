import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/password-reset-forms";

export const metadata: Metadata = { title: "Mot de passe oublié" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="mb-1 font-display text-2xl font-extrabold">Mot de passe oublié</h1>
      <p className="mb-6 text-sm text-muted-foreground">Recevez un lien pour choisir un nouveau mot de passe.</p>
      <ForgotPasswordForm />
    </>
  );
}
