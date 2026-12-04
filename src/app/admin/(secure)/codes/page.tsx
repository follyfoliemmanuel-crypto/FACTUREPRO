import type { Metadata } from "next";
import { AdminTitle, Panel, ResponsiveTable } from "@/components/admin/ui";
import { CodeGenerator, RevokeCodeButton } from "@/components/admin/admin-actions";
import { StatusBadge } from "@/components/admin/status-badge";
import { requireAdmin } from "@/lib/auth/session";
import { listCodes } from "@/lib/data/admin";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Codes d'activation" };

export default async function CodesPage() {
  await requireAdmin();
  const rows = await listCodes();
  return (
    <>
      <AdminTitle title="Codes d'activation" description="Chaque code active 1 mois (2 000 FCFA), une seule fois." />
      <Panel title="Générer des codes" className="mb-6">
        <div className="p-4">
          <CodeGenerator />
        </div>
      </Panel>
      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        empty="Aucun code généré."
        columns={[
          { header: "Code", primary: true, cell: (r) => <span className="font-mono">FP-…-{r.hint}</span> },
          { header: "Note", cell: (r) => r.note || "—" },
          { header: "Créé le", cell: (r) => formatDate(r.createdAt) },
          { header: "Statut", cell: (r) => <StatusBadge state={r.status === "active" ? "available" : r.status} /> },
          { header: "Utilisé par", cell: (r) => (r.usedByEmail ? `${r.usedByEmail} · ${formatDate(r.usedAt)}` : "—") },
          { header: "", cell: (r) => (r.status === "active" ? <RevokeCodeButton id={r.id} hint={r.hint} /> : null) },
        ]}
      />
    </>
  );
}
