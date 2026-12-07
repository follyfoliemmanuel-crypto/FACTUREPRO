"use client";
import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { authClient } from "@/lib/auth/client";
import { authErrorMessage } from "@/lib/auth/errors";
import { safeNext } from "@/lib/auth/safe-next";
import { preparePersistentSession } from "@/app/(auth)/actions";

export { safeNext } from "@/lib/auth/safe-next";

/** Envoi d'un formulaire : lit les champs, bloque le double clic, gère l'erreur. */
function useSubmit(handler: (fd: FormData) => Promise<string | null>) {
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const err = await handler(new FormData(e.currentTarget));
      if (err) setError(err);
    } catch {
      setError("Connexion au serveur impossible. Vérifiez votre réseau et réessayez.");
    } finally {
      setPending(false);
    }
  };
  return { pending, error, onSubmit };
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
            await preparePersistentSession();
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
  const { pending, error, onSubmit } = useSubmit(async (fd) => {
    const email = String(fd.get("email") ?? "").trim().toLowerCase();
    const password = String(fd.get("password") ?? "");
    if (!email || !password) return "Saisissez votre e-mail et votre mot de passe.";
    const { data, error: err } = await authClient.signIn.email({ email, password, rememberMe: true });
    if (err) return authErrorMessage(err, "signin");
    // Compte protégé par la 2FA (administrateurs) : code Google Authenticator demandé.
    if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
      window.location.assign(`/connexion/verification?next=${encodeURIComponent(safeNext(next, "/admin"))}`);
      return null;
    }
    window.location.assign(next);
    return null;
  });
  return (
    <div className="space-y-5">
      {google && (
        <>
          <GoogleButton next={next} />
          <Divider />
        </>
      )}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Adresse e-mail" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Mot de passe" htmlFor="password">
          <PasswordInput id="password" name="password" autoComplete="current-password" required />
        </Field>
        <Link href="/mot-de-passe-oublie" className="-mt-2 block text-right text-sm text-primary hover:underline">
          Mot de passe oublié ?
        </Link>
        {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          Se connecter
        </Button>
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
  const { pending, error, onSubmit } = useSubmit(async (fd) => {
    const name = String(fd.get("name") ?? "").trim().slice(0, 120);
    const email = String(fd.get("email") ?? "").trim().toLowerCase();
    const password = String(fd.get("password") ?? "");
    const confirm = String(fd.get("confirm") ?? "");
    const terms = fd.get("terms");
    if (!name) return "Indiquez votre nom ou celui de votre activité.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Adresse e-mail invalide.";
    if (password.length < 10) return "Le mot de passe doit contenir au moins 10 caractères.";
    if (password.length > 128) return "Mot de passe trop long (128 caractères maximum).";
    if (password !== confirm) return "Les deux mots de passe ne correspondent pas.";
    if (!terms) return "Veuillez accepter les conditions d’utilisation pour continuer.";
    const { error: err } = await authClient.signUp.email({ name, email, password });
    if (err) return authErrorMessage(err, "signup");
    window.location.assign("/abonnement");
    return null;
  });
  return (
    <div className="space-y-5">
      {google && (
        <>
          <GoogleButton next="/abonnement" />
          <Divider />
        </>
      )}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Votre nom ou celui de votre activité" htmlFor="name">
          <Input id="name" name="name" autoComplete="name" maxLength={120} required />
        </Field>
        <Field label="Adresse e-mail" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Mot de passe" htmlFor="password" hint="10 caractères minimum.">
          <PasswordInput id="password" name="password" autoComplete="new-password" minLength={10} required />
        </Field>
        <Field label="Confirmer le mot de passe" htmlFor="confirm">
          <PasswordInput id="confirm" name="confirm" autoComplete="new-password" minLength={10} required />
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="terms" required className="mt-0.5 size-4 accent-[var(--primary)]" />
          <span className="text-muted-foreground">
            J’accepte les{" "}
            <Link href="/conditions" className="font-semibold text-primary hover:underline" target="_blank" rel="noopener noreferrer">
              conditions d’utilisation
            </Link>{" "}
            et la{" "}
            <Link href="/confidentialite" className="font-semibold text-primary hover:underline" target="_blank" rel="noopener noreferrer">
              politique de confidentialité
            </Link>{" "}
            de FACTURE PRO.
          </span>
        </label>
        {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          Créer mon compte
        </Button>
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

export function ForgotPasswordForm() {
  const [sent, setSent] = React.useState(false);
  const { pending, error, onSubmit } = useSubmit(async (fd) => {
    const email = String(fd.get("email") ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Adresse e-mail invalide.";
    const { error: err } = await authClient.requestPasswordReset({ email, redirectTo: "/reinitialiser-mot-de-passe" });
    if (err?.status === 429) return authErrorMessage(err, "reset");
    // Même réponse que le compte existe ou non.
    setSent(true);
    return null;
  });
  if (sent) {
    return (
      <div className="space-y-4">
        <p role="status" className="rounded-lg bg-success/10 p-3 text-sm">
          Si un compte existe pour cette adresse, un lien de réinitialisation vient d&apos;être envoyé.
        </p>
        <p className="text-sm text-muted-foreground">Le lien est valable 15 minutes. Pensez à vérifier vos courriers indésirables.</p>
        <Link href="/connexion" className="block text-center text-sm font-semibold text-primary hover:underline">
          Retour à la connexion
        </Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Adresse e-mail du compte" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Recevoir un lien
      </Button>
      <Link href="/connexion" className="block text-center text-sm text-muted-foreground hover:text-foreground">
        Retour à la connexion
      </Link>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const { pending, error, onSubmit } = useSubmit(async (fd) => {
    const password = String(fd.get("password") ?? "");
    if (password.length < 10 || password.length > 128) return "Le mot de passe doit contenir entre 10 et 128 caractères.";
    if (password !== String(fd.get("confirm") ?? "")) return "Les deux mots de passe ne correspondent pas.";
    const { error: err } = await authClient.resetPassword({ newPassword: password, token });
    if (err) return authErrorMessage(err, "reset");
    window.location.assign("/connexion?reinitialise=1");
    return null;
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Nouveau mot de passe" htmlFor="password" hint="10 caractères minimum.">
        <PasswordInput id="password" name="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <Field label="Confirmer le mot de passe" htmlFor="confirm">
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" minLength={10} required />
      </Field>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Enregistrer le mot de passe
      </Button>
    </form>
  );
}
