import Link from "next/link";
import { AlertTriangle, Ban, CheckCircle2, Eye, Lock, LogIn, ShieldAlert, XCircle } from "lucide-react";
import { AdminTitle, EmptyRow, FilterTabs, Pagination, Panel, ResponsiveTable, StatCard } from "@/components/admin/ui";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireAdmin } from "@/lib/auth/guards";
import { dbJson, dbRows, DbError } from "@/lib/db/server";
import { ALERT_LABELS, AUTH_EVENT_LABELS, FAILURE_LABELS, formatDateTime, pageFromParam } from "@/lib/admin/format";
import { n } from "@/lib/admin/types";
import { isValidIp } from "@/lib/security/request-info";
import { ackAlertAction, liftLockoutAction } from "../actions";

export const metadata = { title: "Sécurité et connexions" };
export const dynamic = "force-dynamic";

const SIZE = 50;
const FILTERS = [
  { value: "all", label: "Toutes" },
  { value: "success", label: "Réussies" },
  { value: "failure", label: "Échouées" },
  { value: "suspicious", label: "Activités suspectes" },
  { value: "reset", label: "Mots de passe" },
];
const PERIODS: Record<string, { label: string; hours: number | null }> = {
  "24h": { label: "24 heures", hours: 24 },
  "7j": { label: "7 jours", hours: 24 * 7 },
  "30j": { label: "30 jours", hours: 24 * 30 },
  tout: { label: "Tout", hours: null },
};

interface Overview {
  attempts_today: number;
  success_today: number;
  failure_today: number;
  locked_accounts: number;
  locked_ips: number;
  suspicious_today: number;
  open_alerts: number;
}
interface EventRow {
  id: number;
  created_at: string;
  event_type: string;
  result: string;
  failure_reason: string | null;
  method: string | null;
  user_id: string | null;
  email_display: string | null;
  ip: string | null;
  browser: string | null;
  os: string | null;
  device: string | null;
  total_count: number;
}
interface AlertRow {
  id: number;
  kind: string;
  severity: string;
  first_seen: string;
  last_seen: string;
  occurrences: number;
  details: Record<string, unknown>;
}
interface LockRow {
  id: number;
  scope: string;
  label: string;
  locked_until: string;
  reason: string;
}

const DEVICE: Record<string, string> = { mobile: "Mobile", tablet: "Tablette", desktop: "Ordinateur", bot: "Robot", unknown: "—" };

function ResultBadge({ r }: { r: EventRow }) {
  if (r.event_type === "suspicious_activity") return <Badge variant="destructive">Suspect</Badge>;
  if (r.event_type === "account_locked" || r.result === "blocked") return <Badge variant="warning">Bloqué</Badge>;
  if (r.result === "success") return <Badge variant="success">Réussi</Badge>;
  if (r.result === "failure") return <Badge variant="destructive">Échec</Badge>;
  return <Badge variant="neutral">Info</Badge>;
}

export default async function SecurityPage(props: {
  searchParams: Promise<{ type?: string; periode?: string; email?: string; ip?: string; page?: string }>;
}) {
  const { ctx } = await requireAdmin();
  const sp = await props.searchParams;
  const type = FILTERS.some((f) => f.value === sp.type) ? sp.type! : "all";
  const periode = sp.periode && sp.periode in PERIODS ? sp.periode : "7j";
  const email = (sp.email ?? "").trim().slice(0, 254);
  const ipRaw = (sp.ip ?? "").trim().slice(0, 45);
  const ip = ipRaw && isValidIp(ipRaw) ? ipRaw : "";
  const page = pageFromParam(sp.page);
  const hours = PERIODS[periode].hours;
  const from = hours ? new Date(Date.now() - hours * 3_600_000).toISOString() : null;

  const [overview, alerts, locks] = await Promise.all([
    dbJson<Overview>(ctx, "app.admin_security_overview"),
    dbRows<AlertRow>(ctx, "app.admin_list_security_alerts", ["open", 20]),
    dbRows<LockRow>(ctx, "app.admin_list_lockouts"),
  ]);
  let events: EventRow[] = [];
  let filterError: string | null = ipRaw && !ip ? "Adresse IP invalide : filtre ignoré." : null;
  try {
    events = await dbRows<EventRow>(ctx, "app.admin_list_auth_events", [
      type, from, null, email || null, ip || null, SIZE, (page - 1) * SIZE,
    ]);
  } catch (e) {
    if (e instanceof DbError && e.kind === "other") filterError = "Filtre invalide.";
    else throw e;
  }
  const total = n(events[0]?.total_count);
  const keep = { type, periode, email: email || undefined, ip: ip || undefined };

  return (
    <>
      <AdminTitle
        title="Sécurité et tentatives de connexion"
        description="Événements journalisés côté serveur. Les mots de passe, codes et jetons ne sont jamais enregistrés."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Tentatives aujourd'hui" value={n(overview.attempts_today)} icon={LogIn} />
        <StatCard label="Connexions réussies" value={n(overview.success_today)} icon={CheckCircle2} tone="success" />
        <StatCard label="Connexions échouées" value={n(overview.failure_today)} icon={XCircle} tone={n(overview.failure_today) ? "warning" : "default"} />
        <StatCard
          label="Comptes bloqués (temporaire)"
          value={n(overview.locked_accounts)}
          hint={n(overview.locked_ips) ? `+ ${n(overview.locked_ips)} IP bloquée(s)` : undefined}
          icon={Lock}
          tone={n(overview.locked_accounts) ? "warning" : "default"}
        />
        <StatCard label="Activités suspectes (jour)" value={n(overview.suspicious_today)} icon={ShieldAlert} tone={n(overview.suspicious_today) ? "danger" : "default"} />
      </div>

      {alerts.length > 0 && (
        <Panel title={`Alertes ouvertes (${alerts.length})`} className="mt-5 border-destructive/30">
          <ul className="divide-y">
            {alerts.map((a) => (
              <li key={a.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <AlertTriangle className={a.severity === "high" ? "mt-0.5 size-5 text-destructive" : "mt-0.5 size-5 text-warning"} />
                  <div className="text-sm">
                    <p className="font-semibold">
                      {ALERT_LABELS[a.kind]?.title ?? a.kind}
                      {a.occurrences > 1 && <span className="ml-2 text-xs font-normal text-muted-foreground">× {a.occurrences}</span>}
                    </p>
                    <p className="text-muted-foreground">{ALERT_LABELS[a.kind]?.text}</p>
                    <p className="text-xs text-muted-foreground">
                      {typeof a.details.ip === "string" && <>IP {a.details.ip} · </>}
                      {typeof a.details.email === "string" && <>{a.details.email} · </>}
                      depuis le {formatDateTime(a.first_seen, true)}, dernier le {formatDateTime(a.last_seen, true)}
                    </p>
                  </div>
                </div>
                <ConfirmAction
                  trigger="Marquer comme traitée"
                  title="Marquer l'alerte comme traitée ?"
                  description="Elle restera consultable. Une nouvelle alerte sera créée si l'incident reprend."
                  confirmLabel="Confirmer"
                  run={ackAlertAction.bind(null, a.id)}
                  successMessage="Alerte traitée"
                />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {locks.length > 0 && (
        <Panel title="Blocages temporaires en cours" className="mt-5">
          <ul className="divide-y">
            {locks.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span>
                  <Badge variant={l.scope === "ip" ? "neutral" : "warning"}>{l.scope === "ip" ? "IP" : "Compte"}</Badge>{" "}
                  <span className="font-mono">{l.label}</span>
                  <span className="text-muted-foreground"> · jusqu&apos;au {formatDateTime(l.locked_until, true)}</span>
                </span>
                <ConfirmAction
                  trigger={<><Ban /> Lever</>}
                  title="Lever ce blocage maintenant ?"
                  description="Les tentatives seront de nouveau autorisées. L'action est journalisée."
                  confirmLabel="Lever le blocage"
                  run={liftLockoutAction.bind(null, l.id)}
                  successMessage="Blocage levé"
                />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <section className="mt-6">
        <h2 className="mb-3 font-display text-lg font-bold">Journal des connexions</h2>
        <form className="mb-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]" role="search">
          <input type="hidden" name="type" value={type} />
          <Input name="email" defaultValue={email} placeholder="Adresse e-mail" aria-label="Filtrer par e-mail" type="email" />
          <Input name="ip" defaultValue={ipRaw} placeholder="Adresse IP" aria-label="Filtrer par IP" />
          <select
            name="periode"
            defaultValue={periode}
            aria-label="Période"
            className="h-11 rounded-lg border border-input bg-card px-3 text-base sm:text-sm"
          >
            {Object.entries(PERIODS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
          <Button type="submit">Filtrer</Button>
        </form>
        {filterError && <p className="mb-3 text-sm text-destructive">{filterError}</p>}
        <FilterTabs base="/admin/connexions" param="type" current={type} options={FILTERS} extra={{ periode, email: email || undefined, ip: ip || undefined }} />
        {events.length === 0 ? (
          <Panel title="Résultats">
            <EmptyRow>Aucun événement pour ces critères.</EmptyRow>
          </Panel>
        ) : (
          <ResponsiveTable
            rows={events}
            rowKey={(r) => String(r.id)}
            empty="Aucun événement."
            columns={[
              {
                header: "Événement",
                primary: true,
                cell: (r) => (
                  <span className="flex flex-wrap items-center gap-2">
                    <ResultBadge r={r} />
                    <span className="font-semibold">{AUTH_EVENT_LABELS[r.event_type] ?? r.event_type}</span>
                    {r.failure_reason && <span className="text-xs text-muted-foreground">· {FAILURE_LABELS[r.failure_reason] ?? r.failure_reason}</span>}
                    {r.method === "oauth" && <span className="text-xs text-muted-foreground">· Google</span>}
                  </span>
                ),
              },
              { header: "Date", cell: (r) => formatDateTime(r.created_at, true) },
              {
                header: "Compte",
                cell: (r) =>
                  r.user_id ? (
                    <Link href={`/admin/utilisateurs/${r.user_id}`} className="text-primary hover:underline">
                      {r.email_display}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">{r.email_display ?? "—"}</span>
                  ),
              },
              { header: "IP", cell: (r) => <span className="font-mono text-xs">{r.ip ?? "—"}</span> },
              { header: "Appareil", cell: (r) => <span className="text-xs">{[r.browser, r.os, DEVICE[r.device ?? "unknown"]].filter(Boolean).join(" · ")}</span> },
              {
                header: "Détail",
                className: "text-right",
                cell: (r) => (
                  <Link href={`/admin/connexions/${r.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                    <Eye className="size-4" /> Voir
                  </Link>
                ),
              },
            ]}
          />
        )}
        <Pagination base="/admin/connexions" page={page} total={total} pageSize={SIZE} params={keep} />
      </section>
    </>
  );
}
