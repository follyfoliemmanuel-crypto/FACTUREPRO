"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { LogOut, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { useToast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth/client";
import { revokeOtherSessionsAction, revokeSessionAction } from "@/app/(auth)/actions";

/** Nom affiché (table auth.user, champ « name »). */
export function NameForm({ initialName }: { initialName: string }) {
  const [pending, setPending] = React.useState(false);
  const router = useRouter();
  const toast = useToast();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
    if (name.length < 2) {
      toast({ kind: "error", title: "Nom trop court", description: "Saisissez au moins 2 caractères." });
      return;
    }
    setPending(true);
    const { error } = await authClient.updateUser({ name });
    setPending(false);
    if (error) {
      toast({ kind: "error", title: "Modification impossible", description: "Réessayez dans un instant." });
      return;
    }
    toast({ kind: "success", title: "Nom mis à jour" });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Nom affiché" htmlFor="settings-name" hint="Visible dans votre espace et sur les documents si l'entreprise n'est pas renseignée.">
        <Input id="settings-name" name="name" defaultValue={initialName} maxLength={120} autoComplete="name" required />
      </Field>
      <Button type="submit" loading={pending}>
        <Save /> Enregistrer
      </Button>
    </form>
  );
}

/** Changement de mot de passe (Better Auth), avec déconnexion des autres appareils. */
export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const toast = useToast();

  if (!hasPassword) {
    return (
      <p className="text-sm text-muted-foreground">
        Votre compte utilise la connexion Google : aucun mot de passe FACTURE PRO n&apos;est défini. La sécurité repose sur
        votre compte Google (mot de passe et double authentification Google).
      </p>
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setError(null);
    const fd = new FormData(e.currentTarget);
    const currentPassword = String(fd.get("current") ?? "");
    const newPassword = String(fd.get("password") ?? "");
    const confirm = String(fd.get("confirm") ?? "");
    if (newPassword.length < 10) {
      setError("Le nouveau mot de passe doit contenir au moins 10 caractères.");
      return;
    }
    if (newPassword !== confirm) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setPending(true);
    const { error: err } = await authClient.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    });
    setPending(false);
    if (err) {
      setError(
        /INVALID_PASSWORD|CURRENT/i.test(err.code ?? "")
          ? "Mot de passe actuel incorrect."
          : "Modification impossible. Vérifiez votre mot de passe actuel et réessayez.",
      );
      return;
    }
    e.currentTarget.reset();
    toast({
      kind: "success",
      title: "Mot de passe modifié",
      description: "Les autres appareils ont été déconnectés.",
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Mot de passe actuel" htmlFor="settings-current">
        <PasswordInput id="settings-current" name="current" autoComplete="current-password" required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nouveau mot de passe" htmlFor="settings-password" hint="10 caractères minimum.">
          <PasswordInput id="settings-password" name="password" autoComplete="new-password" minLength={10} required />
        </Field>
        <Field label="Confirmer" htmlFor="settings-confirm">
          <PasswordInput id="settings-confirm" name="confirm" autoComplete="new-password" minLength={10} required />
        </Field>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" loading={pending}>
        Modifier le mot de passe
      </Button>
    </form>
  );
}

/** Déconnecte toutes les sessions sauf celle-ci. */
export function RevokeOtherSessionsButton({ count }: { count: number }) {
  const [pending, setPending] = React.useState(false);
  const router = useRouter();
  const toast = useToast();

  async function onClick() {
    if (pending) return;
    setPending(true);
    const res = await revokeOtherSessionsAction().catch(() => ({ ok: false, error: "Connexion au serveur impossible." }));
    setPending(false);
    if (!res.ok) {
      toast({ kind: "error", title: "Action impossible", description: res.error ?? "Rechargez la page et réessayez." });
      return;
    }
    toast({ kind: "success", title: "Autres appareils déconnectés" });
    router.refresh();
  }

  return (
    <Button type="button" variant="outline" onClick={onClick} loading={pending} disabled={count === 0}>
      <LogOut /> Déconnecter les autres appareils{count > 0 ? ` (${count})` : ""}
    </Button>
  );
}

/** Déconnecte UN autre appareil (la session courante se ferme avec « Se déconnecter »). */
export function RevokeSessionButton({ sessionId }: { sessionId: string }) {
  const [pending, setPending] = React.useState(false);
  const router = useRouter();
  const toast = useToast();

  async function onClick() {
    if (pending) return;
    setPending(true);
    const res = await revokeSessionAction(sessionId).catch(() => ({ ok: false, error: "Connexion au serveur impossible." }));
    setPending(false);
    if (!res.ok) {
      toast({ kind: "error", title: "Action impossible", description: res.error ?? "Rechargez la page et réessayez." });
      return;
    }
    toast({ kind: "success", title: "Appareil déconnecté" });
    router.refresh();
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick} loading={pending}>
      <LogOut /> Déconnecter
    </Button>
  );
}
