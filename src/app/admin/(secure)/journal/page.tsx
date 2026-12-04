import type { Metadata } from "next";
import { AdminTitle, ResponsiveTable } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth/session";
import { listAudit } from "@/lib/data/admin";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Journal" };

const LABELS: Record<string, string> = {
  "payment.declared": "Paiement déclaré",
  "payment.approved": "Paiement validé",
  "payment.rejected": "Paiement refusé",
  "code.redeemed": "Code utilisé",
  "code.failed": "Code invalide saisi",
  "code.revoked": "Code révoqué",
  "codes.created": "Codes générés",
  "user.disabled": "Compte désactivé",
  "user.enabled": "Compte réactivé",
  "subscription.granted": "Mois ajouté",
  "subscription.ended": "Abonnement arrêté",
  "admin.mfa_enrolled": "2FA activée",
  "admin.mfa_verified": "Accès admin (code 2FA)",
  "owner.promote": "Admin nommé (propriétaire)",
  "owner.revoke": "Admin retiré (propriétaire)",
  "owner.reset-2fa": "2FA réinitialisée (propriétaire)",
};

export default async function JournalPage() {
  await requireAdmin();
  const rows = await listAudit();
  return (
    <>
      <AdminTitle title="Journal" description="Les 200 dernières actions sensibles. Ce journal ne contient aucun mot de passe ni code." />
      <ResponsiveTable
        rows={rows}
        rowKey={(r) => String(r.id)}
        empty="Aucune action enregistrée."
        columns={[
          { header: "Date", primary: true, cell: (r) => formatDate(r.createdAt, true) },
          { header: "Action", cell: (r) => LABELS[r.action] ?? r.action },
          { header: "Par", cell: (r) => r.actorEmail ?? (r.action.startsWith("owner.") ? "Propriétaire" : "—") },
          { header: "Détails", cell: (r) => <span className="break-all font-mono text-xs text-muted-foreground">{Object.keys(r.details).length ? JSON.stringify(r.details) : "—"}</span> },
        ]}
      />
    </>
  );
}
