import type { Metadata } from "next";
import { AdminTitle, FilterTabs, ResponsiveTable } from "@/components/admin/ui";
import { PaymentActions } from "@/components/admin/admin-actions";
import { StatusBadge } from "@/components/admin/status-badge";
import { requireAdmin } from "@/lib/auth/session";
import { listPayments } from "@/lib/data/admin";
import { formatDate } from "@/lib/dates";
import { formatFCFA } from "@/lib/format";

export const metadata: Metadata = { title: "Paiements" };

const STATUSES = ["pending", "approved", "rejected", "all"] as const;

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  await requireAdmin();
  const raw = (await searchParams).statut;
  const status = STATUSES.find((s) => s === raw) ?? "pending";
  const rows = await listPayments(status);
  return (
    <>
      <AdminTitle title="Paiements" description="Vérifiez la réception sur votre téléphone (Flooz / TMoney) avant de valider." />
      <FilterTabs
        base="/admin/paiements"
        param="statut"
        current={status}
        options={[
          { value: "pending", label: "À vérifier" },
          { value: "approved", label: "Validés" },
          { value: "rejected", label: "Refusés" },
          { value: "all", label: "Tous" },
        ]}
      />
      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        empty="Aucun paiement dans cette catégorie."
        columns={[
          { header: "Client", primary: true, cell: (r) => <span className="font-semibold">{r.companyName || r.email}<span className="block text-xs font-normal text-muted-foreground">{r.email}</span></span> },
          { header: "Paiement", cell: (r) => <>{formatFCFA(r.amount)} · {r.method === "flooz" ? "Flooz" : "TMoney"} depuis {r.payerPhone}</> },
          { header: "Référence", cell: (r) => <span className="font-mono text-xs">{r.reference}</span> },
          { header: "Déclaré le", cell: (r) => formatDate(r.createdAt, true) },
          { header: "Statut", cell: (r) => <>{<StatusBadge state={r.status} />}{r.reviewNote && <span className="block text-xs text-muted-foreground">{r.reviewNote}</span>}</> },
          { header: "", cell: (r) => (r.status === "pending" ? <PaymentActions id={r.id} label={`${r.method === "flooz" ? "Flooz" : "TMoney"} ${r.reference}`} /> : null) },
        ]}
      />
    </>
  );
}
