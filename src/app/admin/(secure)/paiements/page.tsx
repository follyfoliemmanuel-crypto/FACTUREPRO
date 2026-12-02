import Link from "next/link";
import { Check, FileImage, X } from "lucide-react";
import { AdminTitle, FilterTabs, Pagination, ResponsiveTable } from "@/components/admin/ui";
import { StatusBadge } from "@/components/admin/status-badge";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { requireAdmin } from "@/lib/auth/guards";
import { dbRows } from "@/lib/db/server";
import { formatDateTime, pageFromParam, PAGE_SIZE } from "@/lib/admin/format";
import { n, type PaymentRow } from "@/lib/admin/types";
import { formatFCFA } from "@/lib/format";
import { rejectPaymentAction, validatePaymentAction } from "../actions";

export const metadata = { title: "Paiements" };
export const dynamic = "force-dynamic";

const FILTERS = [
  { value: "pending", label: "En attente" },
  { value: "validated", label: "Validés" },
  { value: "rejected", label: "Refusés" },
  { value: "all", label: "Tous" },
];

export default async function PaymentsPage(props: { searchParams: Promise<{ statut?: string; page?: string }> }) {
  const { ctx } = await requireAdmin();
  const searchParams = await props.searchParams;
  const statut = FILTERS.some((f) => f.value === searchParams.statut) ? searchParams.statut! : "pending";
  const page = pageFromParam(searchParams.page);
  const rows = await dbRows<PaymentRow>(ctx, "app.admin_list_payments", [
    statut === "all" ? null : statut,
    PAGE_SIZE,
    (page - 1) * PAGE_SIZE,
  ]);
  const total = n(rows[0]?.total_count);

  return (
    <>
      <AdminTitle
        title="Paiements"
        description="Déclarations Flooz / TMoney. Valider un paiement active ou prolonge l'abonnement (opération unique, journalisée)."
      />
      <FilterTabs base="/admin/paiements" param="statut" current={statut} options={FILTERS} />
      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        empty="Aucun paiement dans cette catégorie."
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
          {
            header: "Montant",
            cell: (r) => (
              <span className="tabular font-semibold">
                {formatFCFA(r.amount_declared)} <span className="font-normal text-muted-foreground">({r.months} mois)</span>
              </span>
            ),
          },
          { header: "Moyen", cell: (r) => (r.method === "flooz" ? "Flooz" : "TMoney") },
          { header: "Référence", cell: (r) => <span className="font-mono text-xs">{r.reference ?? "—"}</span> },
          { header: "Déclaré le", cell: (r) => formatDateTime(r.declared_at, true) },
          {
            header: "Preuve",
            cell: (r) =>
              r.has_proof ? (
                <a
                  href={`/admin/paiements/${r.id}/preuve`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  <FileImage className="size-4" /> Voir
                </a>
              ) : (
                <span className="text-muted-foreground">Aucune</span>
              ),
          },
          {
            header: "Statut",
            cell: (r) => (
              <span className="inline-flex flex-col items-end gap-0.5 md:items-start">
                <StatusBadge state={r.status} />
                {r.rejection_reason && <span className="max-w-[220px] text-xs text-muted-foreground">{r.rejection_reason}</span>}
                {r.reviewer_email && <span className="text-xs text-muted-foreground">par {r.reviewer_email}</span>}
              </span>
            ),
          },
          {
            header: "Actions",
            className: "text-right",
            cell: (r) =>
              r.status === "pending" ? (
                <span className="inline-flex gap-2">
                  <ConfirmAction
                    trigger={<><Check /> Valider</>}
                    triggerVariant="default"
                    title="Valider ce paiement ?"
                    description={
                      <>
                        {formatFCFA(r.amount_declared)} via {r.method === "flooz" ? "Flooz" : "TMoney"} pour{" "}
                        <strong>{r.company_name || r.email}</strong>. L&apos;abonnement sera activé ou prolongé de{" "}
                        <strong>{r.months * 30} jours</strong>. Vérifiez d&apos;abord la réception sur votre compte Mobile Money.
                      </>
                    }
                    confirmLabel="Valider et activer"
                    run={validatePaymentAction.bind(null, r.id)}
                    successMessage="Paiement validé"
                  />
                  <ConfirmAction
                    trigger={<><X /> Refuser</>}
                    title="Refuser ce paiement ?"
                    description="L'utilisateur verra le motif du refus. Aucune activation ne sera faite."
                    confirmLabel="Refuser"
                    destructive
                    reason="required"
                    run={rejectPaymentAction.bind(null, r.id)}
                    successMessage="Paiement refusé"
                  />
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">{formatDateTime(r.reviewed_at, true)}</span>
              ),
          },
        ]}
      />
      <Pagination base="/admin/paiements" page={page} total={total} pageSize={PAGE_SIZE} params={{ statut }} />
    </>
  );
}
