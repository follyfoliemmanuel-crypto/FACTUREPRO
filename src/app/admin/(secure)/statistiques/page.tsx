import { AdminTitle, FilterTabs, Panel } from "@/components/admin/ui";
import { BarChart } from "@/components/admin/bar-chart";
import { requireAdmin } from "@/lib/auth/guards";
import { dbRows } from "@/lib/db/server";
import { formatMonthLabel } from "@/lib/admin/format";
import { n, type MonthlyRow } from "@/lib/admin/types";
import { formatFCFA } from "@/lib/format";

export const metadata = { title: "Statistiques" };
export const dynamic = "force-dynamic";

const PERIODS = [
  { value: "6", label: "6 mois" },
  { value: "12", label: "12 mois" },
  { value: "24", label: "24 mois" },
];

interface MethodRow {
  method: string;
  validated_count: number;
  collected: number;
  pending_count: number;
  rejected_count: number;
}

export default async function StatsPage(props: { searchParams: Promise<{ periode?: string }> }) {
  const { ctx } = await requireAdmin();
  const searchParams = await props.searchParams;
  const periode = PERIODS.some((p) => p.value === searchParams.periode) ? searchParams.periode! : "12";
  const [rows, methods] = await Promise.all([
    dbRows<MonthlyRow>(ctx, "app.admin_monthly_stats", [Number(periode)]),
    dbRows<MethodRow>(ctx, "app.admin_payment_methods"),
  ]);
  const series = (key: keyof MonthlyRow) => rows.map((r) => ({ label: formatMonthLabel(r.month), value: n(r[key]) }));
  const sum = (key: keyof MonthlyRow) => rows.reduce((s, r) => s + n(r[key]), 0);
  const totalCollected = methods.reduce((s, m) => s + n(m.collected), 0);
  const k = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)} k` : String(v));

  return (
    <>
      <AdminTitle title="Statistiques" description="Calculées en direct depuis la base. Encaissé = paiements validés uniquement." />
      <FilterTabs base="/admin/statistiques" param="periode" current={periode} options={PERIODS} />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Encaissé (validé)", sum("revenue_collected"), "text-success"],
          ["Déclaré (total)", sum("amount_declared"), ""],
          ["Encore en attente", sum("amount_pending"), "text-warning"],
          ["Refusé", sum("amount_rejected"), "text-destructive"],
        ].map(([label, value, cls]) => (
          <div key={label as string} className="rounded-xl border bg-card p-4 shadow-card">
            <p className="text-xs font-semibold text-muted-foreground">{label}</p>
            <p className={`tabular mt-1 font-display text-xl font-extrabold ${cls}`}>{formatFCFA(value as number)}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Revenus réellement encaissés">
          <BarChart label="Revenus encaissés par mois" color="hsl(var(--success))" format={k} data={series("revenue_collected")} />
        </Panel>
        <Panel title="Inscriptions par mois">
          <BarChart label="Inscriptions par mois" data={series("signups")} />
        </Panel>
        <Panel title="Abonnés actifs par mois">
          <BarChart label="Abonnés actifs par mois" color="hsl(var(--accent))" data={series("active_subscribers")} />
        </Panel>
        <Panel title="Évolution du nombre d'utilisateurs">
          <BarChart label="Utilisateurs cumulés" color="hsl(200 30% 35%)" data={series("users_cumulative")} />
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <Panel title="Répartition des moyens de paiement (validés)">
          <ul className="space-y-4">
            {methods.map((m) => {
              const share = totalCollected ? (n(m.collected) / totalCollected) * 100 : 0;
              return (
                <li key={m.method}>
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold">{m.method === "flooz" ? "Flooz" : "TMoney"}</span>
                    <span className="tabular">
                      {formatFCFA(n(m.collected))} · {n(m.validated_count)} paiement(s)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-secondary" role="img" aria-label={`${Math.round(share)} %`}>
                    <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {n(m.pending_count)} en attente · {n(m.rejected_count)} refusé(s)
                  </p>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="Détail mensuel">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-2">Mois</th>
                  <th>Inscriptions</th>
                  <th>Abonnés actifs</th>
                  <th>Expirations</th>
                  <th>Paiements validés</th>
                  <th className="text-right">Encaissé</th>
                </tr>
              </thead>
              <tbody className="divide-y tabular">
                {[...rows].reverse().map((r) => (
                  <tr key={r.month}>
                    <td className="py-2 font-semibold">{formatMonthLabel(r.month)}</td>
                    <td>{n(r.signups)}</td>
                    <td>{n(r.active_subscribers)}</td>
                    <td>{n(r.expirations)}</td>
                    <td>{n(r.payments_validated)}</td>
                    <td className="text-right font-semibold">{formatFCFA(n(r.revenue_collected))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  );
}
