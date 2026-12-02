"use client";
import * as React from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { requestPasswordResetAction, resetPasswordAction, type AuthFormState } from "@/app/(auth)/actions";

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" loading={pending}>
      {children}
    </Button>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = React.useActionState<AuthFormState, FormData>(requestPasswordResetAction, {});
  if (state.message) {
    return (
      <div className="space-y-4">
        <p role="status" className="rounded-lg bg-success/10 p-3 text-sm">{state.message}</p>
        <p className="text-sm text-muted-foreground">Le lien est valable 15 minutes. Pensez à vérifier vos courriers indésirables.</p>
        <Link href="/connexion" className="block text-center text-sm font-semibold text-primary hover:underline">
          Retour à la connexion
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <Field label="Adresse e-mail du compte" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      {state.error && <p role="alert" className="text-sm font-medium text-destructive">{state.error}</p>}
      <Submit>Recevoir un lien</Submit>
      <Link href="/connexion" className="block text-center text-sm text-muted-foreground hover:text-foreground">
        Retour à la connexion
      </Link>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = React.useActionState<AuthFormState, FormData>(resetPasswordAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <Field label="Nouveau mot de passe" htmlFor="password" hint="10 caractères minimum.">
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <Field label="Confirmer le mot de passe" htmlFor="confirm">
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      {state.error && <p role="alert" className="text-sm font-medium text-destructive">{state.error}</p>}
      <Submit>Enregistrer le mot de passe</Submit>
    </form>
  );
}
