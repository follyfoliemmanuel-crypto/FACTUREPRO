import Link from "next/link";
import { AlarmClock, Banknote, CheckCircle2, Clock, FileText, ShieldAlert, UserPlus, Users, XCircle } from "lucide-react";
import { AdminTitle, EmptyRow, Panel, StatCard } from "@/components/admin/ui";
import { BarChart } from "@/components/admin/bar-chart";
import { StatusBadge } from "@/components/admin/status-badge";
import { requireAdmin } from "@/lib/auth/guards";
import { dbJson, dbRows } from "@/lib/db/server";
import { daysUntil, formatDateTime, formatMonthLabel } from "@/lib/admin/format";
import { n, type Dashboard, type MonthlyRow, type PaymentRow, type SubscriptionRow, type UserRow } from "@/lib/admin/types";
import { formatFCFA } from "@/lib/format";

export const metadata = { title: "Tableau de bord" };
export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const { ctx } = await requireAdmin();
  const [d, security, months, users, payments, expiring] = await Promise.all([
    dbJson<Dashboard>(ctx, "app.admin_dashboard"),
    dbJson<{ open_alerts: number; failure_today: number }>(ctx, "app.admin_security_overview"),
    dbRows<MonthlyRow>(ctx, "app.admin_monthly_stats", [6]),
    dbRows<UserRow>(ctx, "app.admin_list_users", [null, null, 5, 0]),
    dbRows<PaymentRow>(ctx, "app.admin_list_payments", [null, 5, 0]),
    dbRows<SubscriptionRow>(ctx, "app.admin_list_subscriptions", ["expiring", 5, 0]),
  ]);

  return (
    <>
      <AdminTitle title="Tableau de bord" description={`Données en temps réel · ${formatDateTime(d.generated_at, true)} (GMT)`} />
      {n(security.open_alerts) > 0 && (
        <Link
          href="/admin/connexions"
          className="mb-5 flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm hover:bg-destructive/10"
        >
          <ShieldAlert className="size-5 shrink-0 text-destructive" />
          <span className="flex-1">
            <strong>{n(security.open_alerts)} alerte(s) de sécurité</strong> à examiner · {n(security.failure_today)} échec(s) de connexion aujourd&apos;hui.
          </span>
          <span className="font-semibold text-destructive">Voir</span>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Utilisateurs inscrits" value={n(d.users_total)} icon={Users} href="/admin/utilisateurs" />
        <StatCard label="Nouveaux (30 jours)" value={n(d.users_new_30d)} icon={UserPlus} />
        <StatCard label="Abonnements actifs" value={n(d.subs_active)} icon={CheckCircle2} tone="success" href="/admin/abonnements?filtre=active" />
        <StatCard label="Abonnements expirés" value={n(d.subs_expired)} icon={XCircle} tone="warning" href="/admin/abonnements?filtre=expired" />
        <StatCard label="Sans abonnement" value={n(d.subs_pending)} icon={Clock} href="/admin/abonnements?filtre=pending" />
        <StatCard
          label="Paiements validés"
          value={n(d.payments_validated)}
          hint={n(d.payments_pending) ? `${n(d.payments_pending)} en attente` : "Aucun en attente"}
          icon={Banknote}
          href="/admin/paiements"
          tone={n(d.payments_pending) ? "warning" : "success"}
        />
        <StatCard label="Encaissé ce mois" value={formatFCFA(n(d.revenue_month))} hint={`Total : ${formatFCFA(n(d.revenue_total))}`} icon={Banknote} tone="success" />
        <StatCard label="Documents créés" value={n(d.documents_total)} icon={FileText} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel title="Inscriptions par mois">
          <BarChart label="Inscriptions par mois" data={months.map((m) => ({ label: formatMonthLabel(m.month), value: n(m.signups) }))} />
        </Panel>
        <Panel title="Revenus encaissés par mois (paiements validés)">
          <BarChart
            label="Revenus encaissés par mois"
            color="hsl(var(--success))"
            format={(v) => (v >= 1000 ? `${Math.round(v / 1000)} k` : String(v))}
            data={months.map((m) => ({ label: formatMonthLabel(m.month), value: n(m.revenue_collected) }))}
          />
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Panel title="Derniers paiements déclarés" action={<Link href="/admin/paiements" className="text-sm font-semibold text-primary">Tout voir</Link>}>
          {payments.length === 0 ? (
            <EmptyRow>Aucun paiement déclaré.</EmptyRow>
          ) : (
            <ul className="divide-y">
              {payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p.company_name || p.email}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatFCFA(p.amount_declared)} · {p.method === "flooz" ? "Flooz" : "TMoney"} · {formatDateTime(p.declared_at)}
                    </p>
                  </div>
                  <StatusBadge state={p.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Dernières inscriptions" action={<Link href="/admin/utilisateurs" className="text-sm font-semibold text-primary">Tout voir</Link>}>
          {users.length === 0 ? (
            <EmptyRow>Aucune inscription.</EmptyRow>
          ) : (
            <ul className="divide-y">
              {users.map((u) => (
                <li key={u.id}>
                  <Link href={`/admin/utilisateurs/${u.id}`} className="flex items-center justify-between gap-2 py-2.5 text-sm hover:text-primary">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{u.company_name || u.name || u.email}</p>
                      <p className="truncate text-xs text-muted-foreground">{u.email} · {formatDateTime(u.created_at)}</p>
                    </div>
                    <StatusBadge state={u.subscription_state} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Expirent dans 7 jours" action={<AlarmClock className="size-4 text-warning" />}>
          {expiring.length === 0 ? (
            <EmptyRow>Aucun abonnement n&apos;expire dans les 7 jours.</EmptyRow>
          ) : (
            <ul className="divide-y">
              {expiring.map((s) => (
                <li key={s.user_id}>
                  <Link href={`/admin/utilisateurs/${s.user_id}`} className="flex items-center justify-between gap-2 py-2.5 text-sm hover:text-primary">
                    <span className="truncate font-semibold">{s.company_name || s.email}</span>
                    <span className="shrink-0 text-xs font-semibold text-warning">J-{Math.max(0, daysUntil(s.end_date) ?? 0)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
