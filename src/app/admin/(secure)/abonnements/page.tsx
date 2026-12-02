import Link from "next/link";
import { AdminTitle, FilterTabs, Pagination, ResponsiveTable } from "@/components/admin/ui";
import { StatusBadge } from "@/components/admin/status-badge";
import { requireAdmin } from "@/lib/auth/guards";
import { dbRows } from "@/lib/db/server";
import { daysUntil, formatDateTime, pageFromParam, PAGE_SIZE } from "@/lib/admin/format";
import { n, type SubscriptionRow } from "@/lib/admin/types";
import { SUBSCRIPTION_PRICE_LABEL } from "@/lib/subscription";

export const metadata = { title: "Abonnements" };
export const dynamic = "force-dynamic";

const FILTERS = [
  { value: "all", label: "Tous" },
  { value: "active", label: "Actifs" },
  { value: "expiring", label: "Expirent sous 7 j" },
  { value: "expired", label: "Expirés" },
  { value: "pending", label: "Sans abonnement" },
  { value: "disabled", label: "Désactivés" },
];

export default async function SubscriptionsPage(props: { searchParams: Promise<{ filtre?: string; page?: string }> }) {
  const { ctx } = await requireAdmin();
  const searchParams = await props.searchParams;
  const filtre = FILTERS.some((f) => f.value === searchParams.filtre) ? searchParams.filtre! : "all";
  const page = pageFromParam(searchParams.page);
  const rows = await dbRows<SubscriptionRow>(ctx, "app.admin_list_subscriptions", [filtre, PAGE_SIZE, (page - 1) * PAGE_SIZE]);
  const total = n(rows[0]?.total_count);

  return (
    <>
      <AdminTitle
        title="Abonnements"
        description={`Formule unique : ${SUBSCRIPTION_PRICE_LABEL} / mois. Activation, prolongation et désactivation depuis la fiche de l'utilisateur.`}
      />
      <FilterTabs base="/admin/abonnements" param="filtre" current={filtre} options={FILTERS} />
      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.user_id}
        empty="Aucun abonnement dans cette catégorie."
        columns={[
          {
            header: "Utilisateur",
            primary: true,
            cell: (r) => (
              <Link href={`/admin/utilisateurs/${r.user_id}`} className="block hover:text-primary">
                <span className="block font-semibold">{r.company_name || r.email}</span>
                <span className="block text-xs text-muted-foreground">{r.email}</span>
              </Link>
            ),
          },
          { header: "Statut", cell: (r) => <StatusBadge state={r.state} /> },
          { header: "Début", cell: (r) => formatDateTime(r.start_date) },
          {
            header: "Expiration",
            cell: (r) => {
              const d = daysUntil(r.end_date);
              return (
                <span>
                  {formatDateTime(r.end_date)}
                  {r.state === "active" && d !== null && d <= 7 && <span className="ml-1 text-xs font-semibold text-warning">J-{Math.max(0, d)}</span>}
                </span>
              );
            },
          },
          { header: "Dernier renouvellement", cell: (r) => formatDateTime(r.last_renewed_at) },
          {
            header: "Activations",
            cell: (r) => (
              <Link href={`/admin/utilisateurs/${r.user_id}`} className="tabular font-semibold text-primary hover:underline">
                {n(r.activations)} · historique
              </Link>
            ),
          },
        ]}
      />
      <Pagination base="/admin/abonnements" page={page} total={total} pageSize={PAGE_SIZE} params={{ filtre }} />
    </>
  );
}
