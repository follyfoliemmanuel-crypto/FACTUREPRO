import Link from "next/link";
import { Ban } from "lucide-react";
import { AdminTitle, FilterTabs, Pagination, Panel, ResponsiveTable } from "@/components/admin/ui";
import { StatusBadge } from "@/components/admin/status-badge";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { CodeGenerator } from "@/components/admin/code-generator";
import { requireAdmin } from "@/lib/auth/guards";
import { dbRows } from "@/lib/db/server";
import { formatDateTime, pageFromParam, PAGE_SIZE } from "@/lib/admin/format";
import { n, type CodeRow } from "@/lib/admin/types";
import { revokeCodeAction } from "../actions";

export const metadata = { title: "Codes d'activation" };
export const dynamic = "force-dynamic";

const FILTERS = [
  { value: "available", label: "Disponibles" },
  { value: "used", label: "Utilisés" },
  { value: "expired", label: "Expirés" },
  { value: "revoked", label: "Révoqués" },
  { value: "all", label: "Tous" },
];

export default async function CodesPage(props: { searchParams: Promise<{ etat?: string; page?: string }> }) {
  const { ctx } = await requireAdmin();
  const searchParams = await props.searchParams;
  const etat = FILTERS.some((f) => f.value === searchParams.etat) ? searchParams.etat! : "available";
  const page = pageFromParam(searchParams.page);
  const rows = await dbRows<CodeRow>(ctx, "app.admin_list_codes", [etat, PAGE_SIZE, (page - 1) * PAGE_SIZE]);
  const total = n(rows[0]?.total_count);

  return (
    <>
      <AdminTitle
        title="Codes d'activation"
        description="Codes à usage unique, stockés uniquement sous forme d'empreinte (SHA-256). 5 essais erronés max. par utilisateur en 15 min."
      />
      <Panel title="Générer des codes" className="mb-6">
        <CodeGenerator />
      </Panel>
      <FilterTabs base="/admin/codes" param="etat" current={etat} options={FILTERS} />
      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        empty="Aucun code dans cette catégorie."
        columns={[
          {
            header: "Code",
            primary: true,
            cell: (r) => (
              <span className="flex items-center gap-2">
                <span className="font-mono font-semibold">FP-••••-••••-••••-{r.code_hint}</span>
                <StatusBadge state={r.state} />
              </span>
            ),
          },
          { header: "Durée", cell: (r) => `${r.duration_days} jours` },
          { header: "Créé le", cell: (r) => <span title={r.created_by_email ?? ""}>{formatDateTime(r.created_at)}</span> },
          { header: "Valable jusqu'au", cell: (r) => formatDateTime(r.expires_at) },
          { header: "Note", cell: (r) => <span className="text-muted-foreground">{r.note ?? "—"}</span> },
          {
            header: "Utilisé par",
            cell: (r) =>
              r.used_by ? (
                <Link href={`/admin/utilisateurs/${r.used_by}`} className="text-primary hover:underline">
                  {r.used_by_email} · {formatDateTime(r.used_at, true)}
                </Link>
              ) : (
                "—"
              ),
          },
          {
            header: "Action",
            className: "text-right",
            cell: (r) =>
              r.state === "available" ? (
                <ConfirmAction
                  trigger={<><Ban /> Révoquer</>}
                  title="Révoquer ce code ?"
                  description={`Le code se terminant par ${r.code_hint} ne pourra plus être utilisé.`}
                  confirmLabel="Révoquer"
                  destructive
                  run={revokeCodeAction.bind(null, r.id)}
                  successMessage="Code révoqué"
                />
              ) : null,
          },
        ]}
      />
      <Pagination base="/admin/codes" page={page} total={total} pageSize={PAGE_SIZE} params={{ etat }} />
    </>
  );
}
