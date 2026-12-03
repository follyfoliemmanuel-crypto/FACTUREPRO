"use client";
import * as React from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { signInWithPassword, signUpWithPassword, type AuthFormState } from "@/app/(auth)/actions";

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" loading={pending}>
      {children}
    </Button>
  );
}

export function GoogleButton({ next }: { next: string }) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        loading={loading}
        onClick={async () => {
          setLoading(true);
          setError(null);
          try {
            await authClient.signIn.social({ provider: "google", callbackURL: next });
          } catch {
            setError("Connexion Google impossible. Réessayez.");
            setLoading(false);
          }
        }}
      >
        {!loading && (
          <svg viewBox="0 0 24 24" aria-hidden className="size-5">
            <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.6 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
          </svg>
        )}
        Continuer avec Google
      </Button>
      {error && <p className="text-center text-sm text-destructive">{error}</p>}
    </div>
  );
}

function Divider() {
  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function SignInForm({ next, google }: { next: string; google: boolean }) {
  const [state, action] = React.useActionState<AuthFormState, FormData>(signInWithPassword, {});
  return (
    <div className="space-y-5">
      {google && (
        <>
          <GoogleButton next={next} />
          <Divider />
        </>
      )}
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <Field label="Adresse e-mail" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Mot de passe" htmlFor="password">
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
        <Link href="/mot-de-passe-oublie" className="-mt-2 block text-right text-sm text-primary hover:underline">
          Mot de passe oublié ?
        </Link>
        {state.error && <p role="alert" className="text-sm font-medium text-destructive">{state.error}</p>}
        <Submit>Se connecter</Submit>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Pas encore de compte ?{" "}
        <Link href="/inscription" className="font-semibold text-primary hover:underline">
          Créer un compte
        </Link>
      </p>
    </div>
  );
}

export function SignUpForm({ google }: { google: boolean }) {
  const [state, action] = React.useActionState<AuthFormState, FormData>(signUpWithPassword, {});
  return (
    <div className="space-y-5">
      {google && (
        <>
          <GoogleButton next="/abonnement" />
          <Divider />
        </>
      )}
      <form action={action} className="space-y-4">
        <Field label="Votre nom ou celui de votre activité" htmlFor="name">
          <Input id="name" name="name" autoComplete="name" maxLength={120} required />
        </Field>
        <Field label="Adresse e-mail" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Mot de passe" htmlFor="password" hint="10 caractères minimum.">
          <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
        </Field>
        {state.error && <p role="alert" className="text-sm font-medium text-destructive">{state.error}</p>}
        <Submit>Créer mon compte</Submit>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Déjà inscrit ?{" "}
        <Link href="/connexion" className="font-semibold text-primary hover:underline">
          Se connecter
        </Link>
      </p>
    </div>
  );
}
