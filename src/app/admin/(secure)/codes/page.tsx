import type { Metadata } from "next";
import { AdminTitle, Panel, ResponsiveTable } from "@/components/admin/ui";
import {
  AssignCodeUserButton,
  CodeGenerator,
  PaymentActions,
  RevokeCodeButton,
  SendCodeEmailButton,
  SendCodeInAppButton,
  SendCodeWhatsAppButton,
} from "@/components/admin/admin-actions";
import { StatusBadge } from "@/components/admin/status-badge";
import { requireAdmin } from "@/lib/auth/session";
import { listCodes, listPayments, listUsers } from "@/lib/data/admin";
import { formatDate } from "@/lib/dates";
import { formatFCFA } from "@/lib/format";

export const metadata: Metadata = { title: "Gestion des activations" };

export default async function CodesPage() {
  await requireAdmin();
  const [rows, users, pendingPayments] = await Promise.all([listCodes(), listUsers("", 500), listPayments("pending")]);
  const userOptions = users.map((u) => ({ id: u.id, email: u.email, name: u.name }));
  const now = new Date();

  return (
    <>
      <AdminTitle
        title="Gestion des activations"
        description="Validez les demandes de paiement, générez des codes sécurisés (2 000 FCFA / 30 jours) et envoyez-les par e-mail, WhatsApp ou notification."
      />

      {pendingPayments.length > 0 && (
        <Panel title={`Demandes d'activation / paiements en attente (${pendingPayments.length})`} className="mb-6">
          <ResponsiveTable
            rows={pendingPayments}
            rowKey={(p) => p.id}
            empty="Aucune demande en attente."
            columns={[
              {
                header: "Client",
                primary: true,
                cell: (p) => (
                  <div>
                    <p className="font-semibold">{p.companyName || p.email}</p>
                    <p className="text-xs text-muted-foreground">{p.email}</p>
                  </div>
                ),
              },
              { header: "Canal", cell: (p) => `${p.method === "flooz" ? "Flooz" : "TMoney"} · ${p.payerPhone}` },
              { header: "Référence", cell: (p) => <span className="font-mono text-xs">{p.reference}</span> },
              { header: "Montant", cell: (p) => formatFCFA(p.amount) },
              { header: "Date", cell: (p) => formatDate(p.createdAt, true) },
              { header: "Actions", cell: (p) => <PaymentActions id={p.id} label={`${p.method} ${p.payerPhone}`} /> },
            ]}
          />
        </Panel>
      )}

      <Panel title="Générer et attribuer un code" className="mb-6">
        <div className="p-1">
          <CodeGenerator users={userOptions} />
        </div>
      </Panel>

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        empty="Aucun code généré."
        columns={[
          {
            header: "Code",
            primary: true,
            cell: (r) => (
              <div className="min-w-0">
                <span className="font-mono text-[13px]">FP-•••-{r.hint}</span>
                {r.note && <p className="mt-0.5 break-words text-xs text-muted-foreground">{r.note}</p>}
              </div>
            ),
          },
          {
            header: "Client assigné",
            cell: (r) =>
              r.assignedToEmail ? (
                <div className="min-w-0 text-xs">
                  <p className="truncate font-medium">{r.assignedToName || r.assignedToEmail}</p>
                  <p className="break-all text-muted-foreground">{r.assignedToEmail}</p>
                </div>
              ) : (
                "—"
              ),
          },
          { header: "Validité", cell: (r) => <span className="text-xs">{r.expiresAt ? formatDate(r.expiresAt) : "Sans expiration"}</span> },
          {
            header: "Statut",
            cell: (r) => {
              const expired = r.status === "active" && r.expiresAt && new Date(r.expiresAt).getTime() < now.getTime();
              return <StatusBadge state={expired ? "expired" : r.status === "active" ? "available" : r.status} />;
            },
          },
          {
            header: "Suivi",
            cell: (r) => (
              <div className="space-y-0.5 text-xs">
                <p className="text-muted-foreground">
                  {r.lastSentAt
                    ? `${r.lastSentChannel === "email" ? "E-mail" : r.lastSentChannel === "whatsapp" ? "WhatsApp" : "In-app"} · ${formatDate(r.lastSentAt, true)}`
                    : "Jamais envoyé"}
                </p>
                <p className="break-all text-muted-foreground">
                  {r.usedByEmail ? `Utilisé par ${r.usedByEmail}` : "Non utilisé"}
                </p>
              </div>
            ),
          },
          {
            header: "Actions",
            cell: (r) => {
              const expired = r.status === "active" && r.expiresAt && new Date(r.expiresAt).getTime() < now.getTime();
              if (r.status !== "active" || expired) return null;
              return (
                <div className="flex max-w-[220px] flex-wrap items-start gap-1.5">
                  <AssignCodeUserButton id={r.id} users={userOptions} />
                  {r.assignedToEmail && r.hasEncrypted && <SendCodeEmailButton id={r.id} email={r.assignedToEmail} />}
                  {r.hasEncrypted && <SendCodeWhatsAppButton id={r.id} />}
                  {r.assignedToUserId && <SendCodeInAppButton id={r.id} />}
                  <RevokeCodeButton id={r.id} hint={r.hint} />
                </div>
              );
            },
          },
        ]}
      />
    </>
  );
}
