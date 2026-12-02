import Link from "next/link";
import { AdminTitle, FilterTabs, Pagination, ResponsiveTable } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth/guards";
import { dbRows } from "@/lib/db/server";
import { ACTION_LABELS, formatDateTime, pageFromParam } from "@/lib/admin/format";
import { n, type AuditRow } from "@/lib/admin/types";

export const metadata = { title: "Journal" };
export const dynamic = "force-dynamic";

const SIZE = 50;
const FILTERS = [
  { value: "all", label: "Tout" },
  { value: "payment.", label: "Paiements" },
  { value: "subscription.", label: "Abonnements" },
  { value: "code.", label: "Codes" },
  { value: "account.", label: "Comptes" },
  { value: "admin.", label: "Administrateurs" },
];

function summarize(details: Record<string, unknown>): string {
  const parts: string[] = [];
  if (details.amount) parts.push(`${details.amount} FCFA`);
  if (details.method) parts.push(String(details.method) === "flooz" ? "Flooz" : "TMoney");
  if (details.months) parts.push(`${details.months} mois`);
  if (details.days) parts.push(`${details.days} jours`);
  if (details.count) parts.push(`${details.count} code(s)`);
  if (details.hint) parts.push(`code …${details.hint}`);
  if (details.reason) parts.push(`motif : ${details.reason}`);
  return parts.join(" · ");
}

export default async function AuditPage(props: { searchParams: Promise<{ type?: string; cible?: string; page?: string }> }) {
  const { ctx } = await requireAdmin();
  const searchParams = await props.searchParams;
  const type = FILTERS.some((f) => f.value === searchParams.type) ? searchParams.type! : "all";
  const cible = searchParams.cible && /^[A-Za-z0-9_-]{1,128}$/.test(searchParams.cible) ? searchParams.cible : undefined;
  const page = pageFromParam(searchParams.page);
  const rows = await dbRows<AuditRow>(ctx, "app.admin_list_audit", [
    type === "all" ? null : type,
    cible ?? null,
    SIZE,
    (page - 1) * SIZE,
  ]);
  const total = n(rows[0]?.total_count);

  return (
    <>
      <AdminTitle
        title="Journal des actions"
        description="Ajout seul : ces entrées ne peuvent être ni modifiées ni supprimées, y compris par un administrateur."
      />
      {cible && (
        <p className="mb-3 text-sm">
          Filtré sur un compte ·{" "}
          <Link href="/admin/journal" className="font-semibold text-primary hover:underline">
            retirer le filtre
          </Link>
        </p>
      )}
      <FilterTabs base="/admin/journal" param="type" current={type} options={FILTERS} extra={{ cible }} />
      <ResponsiveTable
        rows={rows}
        rowKey={(r) => String(r.id)}
        empty="Aucune entrée."
        columns={[
          {
            header: "Action",
            primary: true,
            cell: (r) => (
              <span>
                <span className="block font-semibold">{ACTION_LABELS[r.action] ?? r.action}</span>
                <span className="block text-xs text-muted-foreground">{summarize(r.details)}</span>
              </span>
            ),
          },
          { header: "Date", cell: (r) => formatDateTime(r.created_at, true) },
          {
            header: "Par",
            cell: (r) => (r.actor_role === "system" ? "Système (propriétaire)" : r.actor_email ?? "—"),
          },
          {
            header: "Compte concerné",
            cell: (r) =>
              r.target_user_id ? (
                <Link href={`/admin/utilisateurs/${r.target_user_id}`} className="text-primary hover:underline">
                  {r.target_email ?? r.target_user_id}
                </Link>
              ) : (
                "—"
              ),
          },
        ]}
      />
      <Pagination base="/admin/journal" page={page} total={total} pageSize={SIZE} params={{ type, cible }} />
    </>
  );
}
