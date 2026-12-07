import type { Metadata } from "next";
import { Activity, AlertTriangle, MessagesSquare, RefreshCw, Sparkles } from "lucide-react";
import { AdminTitle, EmptyRow, Panel, ResponsiveTable, StatCard } from "@/components/admin/ui";
import { AiSettingsForm } from "@/components/admin/ai-settings-form";
import { requireAdmin } from "@/lib/auth/session";
import { aiUsageStats } from "@/lib/data/ai";
import { getAiSettings, openRouterKey } from "@/lib/ai/config";
import { formatFCFA } from "@/lib/format";

export const metadata: Metadata = { title: "Assistant IA — réglages" };
export const dynamic = "force-dynamic";

export default async function AdminAiPage() {
  await requireAdmin();
  const [settings, stats] = await Promise.all([getAiSettings(), aiUsageStats()]);
  const keyConfigured = Boolean(openRouterKey());

  return (
    <>
      <AdminTitle
        title="Assistant IA"
        description="Configuration, consommation et erreurs. Aucune clé n'est affichée ni stockée en base."
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Appels aujourd'hui"
          value={stats.today.calls}
          hint={`${stats.today.fallbacks} bascule${stats.today.fallbacks > 1 ? "s" : ""} vers le secours`}
          icon={MessagesSquare}
        />
        <StatCard label="Appels (7 jours)" value={stats.week.calls} hint={`${stats.week.tokens} tokens`} icon={Activity} />
        <StatCard
          label="Erreurs aujourd'hui"
          value={stats.today.errors}
          hint={stats.today.errors > 0 ? "Consultez le détail plus bas" : "Aucune erreur"}
          icon={AlertTriangle}
          tone={stats.today.errors > 0 ? "warning" : "success"}
        />
        <StatCard
          label="Modèle principal"
          value={settings.enabled ? (keyConfigured ? "Actif" : "Clé absente") : "Désactivé"}
          hint={settings.primaryModel}
          icon={Sparkles}
          tone={!settings.enabled || !keyConfigured ? "warning" : "success"}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Réglages" className="xl:col-span-2">
          <AiSettingsForm initial={settings} keyConfigured={keyConfigured} />
        </Panel>

        <Panel title="Consommation par modèle (30 jours)">
          <ResponsiveTable
            rows={stats.byModel}
            rowKey={(r) => r.model}
            empty="Aucun appel enregistré pour le moment."
            columns={[
              { header: "Modèle", primary: true, cell: (r) => <span className="font-semibold">{r.model}</span> },
              { header: "Appels", cell: (r) => <span className="tabular">{r.calls}</span> },
              { header: "Erreurs", cell: (r) => <span className="tabular">{r.errors}</span> },
              { header: "Tokens", cell: (r) => <span className="tabular">{r.tokens}</span> },
            ]}
          />
        </Panel>

        <Panel
          title="Dernières erreurs"
          action={
            stats.recentErrors.length > 0 ? <RefreshCw className="size-4 text-muted-foreground" aria-hidden /> : undefined
          }
        >
          {stats.recentErrors.length === 0 ? (
            <EmptyRow>Aucune erreur enregistrée. C&apos;est bon signe.</EmptyRow>
          ) : (
            <ul className="divide-y text-sm">
              {stats.recentErrors.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-2 py-2 first:pt-0 last:pb-0">
                  <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                    {e.code || "inconnu"}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{e.model || "—"}</span>
                  <span className="text-xs text-muted-foreground">{e.scope}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(e.createdAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Activité des 14 derniers jours">
          {stats.byDay.length === 0 ? (
            <EmptyRow>Aucune activité enregistrée.</EmptyRow>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {stats.byDay.map((d) => {
                const max = Math.max(1, ...stats.byDay.map((x) => x.calls));
                return (
                  <li key={d.day} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-xs text-muted-foreground">{d.day}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((d.calls / max) * 100)}%` }} />
                    </div>
                    <span className="tabular w-14 text-right text-xs">
                      {d.calls}
                      {d.errors > 0 ? <span className="text-destructive"> · {d.errors} err.</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Totaux">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Appels 7 jours</dt>
              <dd className="tabular font-display text-lg font-bold">{stats.week.calls}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Appels 30 jours</dt>
              <dd className="tabular font-display text-lg font-bold">{stats.month.calls}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Erreurs 30 jours</dt>
              <dd className="tabular font-display text-lg font-bold">{stats.month.errors}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Tokens 30 jours</dt>
              <dd className="tabular font-display text-lg font-bold">{stats.month.tokens}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-muted-foreground">
            L&apos;abonnement FACTURE PRO reste à {formatFCFA(2000)} par mois, quel que soit l&apos;usage de l&apos;assistant.
          </p>
        </Panel>
      </div>
    </>
  );
}
