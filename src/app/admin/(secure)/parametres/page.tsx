import type { Metadata } from "next";
import { BellRing, KeyRound, Monitor, ShieldCheck, UserRound } from "lucide-react";
import { AdminTitle, Panel } from "@/components/admin/ui";
import { StatusBadge } from "@/components/admin/status-badge";
import { PasswordForm, RevokeOtherSessionsButton } from "@/components/settings/settings-forms";
import { SessionsPanel } from "@/components/settings/sessions-panel";
import { NotificationSettings } from "@/components/settings/notification-settings";
import { requireAdmin } from "@/lib/auth/session";
import { hasPassword } from "@/lib/auth/mfa";
import { listUserSessions } from "@/lib/auth/sessions";
import { getNotificationPreferences } from "@/lib/data/notifications";
import { listPushDevices, pushConfigured, pushPublicKey } from "@/lib/push";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Paramètres" };
export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const { user, profile } = await requireAdmin();
  const [sessions, password, preferences, devices] = await Promise.all([
    listUserSessions(user.id),
    hasPassword(user.id),
    getNotificationPreferences(user.id),
    listPushDevices(user.id),
  ]);
  const otherSessions = sessions.filter((s) => s.id !== user.sessionId).length;

  return (
    <>
      <AdminTitle
        title="Paramètres"
        description="Compte administrateur, mot de passe et appareils connectés."
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Compte administrateur" action={<StatusBadge state="admin" />}>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs font-semibold text-muted-foreground">Adresse e-mail</dt>
              <dd className="mt-0.5 font-medium">{user.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-muted-foreground">Rôle</dt>
              <dd className="mt-0.5 font-medium">Administrateur{profile.status !== "active" ? " (compte inactif)" : ""}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-muted-foreground">Double authentification</dt>
              <dd className="mt-0.5">
                {user.twoFactorEnabled ? <StatusBadge state="active" /> : <StatusBadge state="none" />}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-muted-foreground">Dernière vérification 2FA (cette session)</dt>
              <dd className="mt-0.5 font-medium">{formatDate(user.mfaVerifiedAt, true)}</dd>
            </div>
          </dl>
          <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
            Le rôle et la 2FA se modifient uniquement côté serveur (<code>npm run admin</code>). Un code Google
            Authenticator est redemandé toutes les 12 heures.
          </p>
        </Panel>

        <Panel title="Mot de passe">
          <PasswordForm hasPassword={password} />
          <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
            Le changement de mot de passe déconnecte automatiquement les autres appareils.
          </p>
        </Panel>

        <Panel title="Sessions actives" action={<Monitor className="size-4 text-muted-foreground" />} className="lg:col-span-2">
          <SessionsPanel sessions={sessions} currentId={user.sessionId} />
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
            <RevokeOtherSessionsButton count={otherSessions} />
          </div>
        </Panel>

        <Panel
          title="Notifications administrateur"
          action={<BellRing className="size-4 text-muted-foreground" />}
          className="lg:col-span-2"
        >
          <NotificationSettings
            adminMode
            initialPreferences={preferences}
            publicKey={pushPublicKey()}
            configured={pushConfigured()}
            devices={devices.map((d) => ({
              id: d.id,
              endpoint: d.endpoint,
              userAgent: d.userAgent,
              lastSeenAt:
                d.lastSeenAt instanceof Date ? d.lastSeenAt.toISOString() : String(d.lastSeenAt ?? new Date().toISOString()),
            }))}
          />
        </Panel>

        <Panel title="Règles de sécurité" className="lg:col-span-2">
          <ul className="space-y-2 text-sm">
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>La double authentification est obligatoire pour ouvrir l&apos;administration.</span>
            </li>
            <li className="flex items-start gap-2">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>Les mots de passe sont chiffrés par Better Auth et ne sont jamais lisibles, même par un administrateur.</span>
            </li>
            <li className="flex items-start gap-2">
              <UserRound className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>Les paiements, codes et changements de compte sont journalisés (auteur, date, cible).</span>
            </li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
