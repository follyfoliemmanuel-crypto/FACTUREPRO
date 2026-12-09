import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/layout/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NameForm, PasswordForm, RevokeOtherSessionsButton } from "@/components/settings/settings-forms";
import { SessionsPanel } from "@/components/settings/sessions-panel";
import { requireUser } from "@/lib/auth/session";
import { hasPassword } from "@/lib/auth/mfa";
import { listUserSessions } from "@/lib/auth/sessions";

export const metadata: Metadata = { title: "Paramètres" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { user, profile } = await requireUser("/parametres");
  const [sessions, password] = await Promise.all([listUserSessions(user.id), hasPassword(user.id)]);
  const otherSessions = sessions.filter((s) => s.id !== user.sessionId).length;

  return (
    <div className="container max-w-4xl space-y-5 py-6 lg:py-10">
      <PageHeader title="Paramètres" description="Votre compte, votre mot de passe et vos appareils connectés." />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRound className="size-4 text-primary" /> Profil
          </CardTitle>
          <CardDescription>Ces informations identifient votre compte FACTURE PRO.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">Adresse e-mail</p>
            <p className="mt-1 text-sm font-medium">{user.email}</p>
            <p className="text-xs text-muted-foreground">L&apos;adresse e-mail ne peut pas être modifiée ici.</p>
            <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="size-4 text-primary" /> Tutoriel interactif
          </CardTitle>
          <CardDescription>
            Besoin de revoir comment configurer votre entreprise, créer un devis ou envoyer sur WhatsApp ?
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Recommencer le tutoriel ne modifie ni vos documents ni vos paramètres.
          </p>
          <Link href="/aide" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            Recommencer le tutoriel
          </Link>
        </CardContent>
      </Card>
    </div>
          <NameForm initialName={user.name} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-primary" /> Mot de passe
          </CardTitle>
          <CardDescription>Choisissez un mot de passe long et unique, jamais réutilisé ailleurs.</CardDescription>
        </CardHeader>
        <CardContent>
          <PasswordForm hasPassword={password} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" /> Sécurité et appareils
          </CardTitle>
          <CardDescription>
            {sessions.length} session{sessions.length > 1 ? "s" : ""} active{sessions.length > 1 ? "s" : ""}. Si vous ne
            reconnaissez pas un appareil, déconnectez les autres sessions puis changez votre mot de passe.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <SessionsPanel sessions={sessions} currentId={user.sessionId} />
          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            <RevokeOtherSessionsButton count={otherSessions} />
            <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="size-4 text-primary" /> Tutoriel interactif
          </CardTitle>
          <CardDescription>
            Besoin de revoir comment configurer votre entreprise, créer un devis ou envoyer sur WhatsApp ?
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Recommencer le tutoriel ne modifie ni vos documents ni vos paramètres.
          </p>
          <Link href="/aide" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            Recommencer le tutoriel
          </Link>
        </CardContent>
      </Card>
    </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" /> Double authentification (2FA)
          </CardTitle>
          <CardDescription>
            {user.twoFactorEnabled
              ? "Un code Google Authenticator est demandé à chaque connexion."
              : "Non activée. Elle est obligatoire pour les comptes administrateurs ; pour un compte client, protégez surtout votre boîte e-mail (mot de passe + 2FA Google)."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm">
            Statut :{" "}
            <span className={user.twoFactorEnabled ? "font-semibold text-success" : "font-semibold text-muted-foreground"}>
              {user.twoFactorEnabled ? "Activée" : "Non activée"}
            </span>
            {profile.role === "admin" && <span className="ml-2 text-xs text-muted-foreground">(compte administrateur)</span>}
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="size-4 text-primary" /> Tutoriel interactif
          </CardTitle>
          <CardDescription>
            Besoin de revoir comment configurer votre entreprise, créer un devis ou envoyer sur WhatsApp ?
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Recommencer le tutoriel ne modifie ni vos documents ni vos paramètres.
          </p>
          <Link href="/aide" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            Recommencer le tutoriel
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
