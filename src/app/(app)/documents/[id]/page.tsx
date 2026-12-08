import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConvertDevisButton } from "@/components/documents/convert-devis-button";
import { DocumentEditor, type ExistingDocument } from "@/components/documents/document-editor";
import { PaymentsPanel } from "@/components/documents/payments-panel";
import { requireAccess } from "@/lib/auth/session";
import { listClients } from "@/lib/data/clients";
import { listCustomUnits } from "@/lib/data/custom-units";
import { getDocument } from "@/lib/data/documents";
import { listDocumentPayments } from "@/lib/data/payments";

export const metadata: Metadata = { title: "Document" };

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireAccess(`/documents/${id}`);
  const doc = await getDocument(user.id, id);
  if (!doc) notFound();
  const [clientRows, customUnits] = await Promise.all([listClients(user.id), listCustomUnits(user.id)]);
  const clients = clientRows.map((c) => ({ id: c.id, name: c.name, phone: c.phone, neighborhood: c.neighborhood }));
  const payments = doc.type === "facture" ? await listDocumentPayments(user.id, doc.id) : [];
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);

  return (
    <>
      {doc.type === "devis" && <ConvertDevisButton id={doc.id} />}
      <DocumentEditor
        key={doc.id}
        initialType={doc.type}
        clients={clients}
        customUnits={customUnits}
        existing={{
          id: doc.id,
          numero: doc.numero,
          type: doc.type,
          date: doc.issueDate,
          dueDate: doc.dueDate ?? undefined,
          clientId: doc.clientId,
          client: doc.client,
          items: doc.items,
          discount: doc.discount,
          notes: doc.notes,
          renderSettings: (doc.renderSettings as ExistingDocument["renderSettings"]) ?? null,
        }}
      />
      {doc.type === "facture" && (
        <PaymentsPanel
          documentId={doc.id}
          total={doc.total}
          paid={paid}
          initial={payments.map((p) => ({
            id: p.id,
            amount: p.amount,
            method: p.method,
            paidAt: p.paidAt,
            reference: p.reference,
            note: p.note,
            hasProof: Boolean(p.proofKey),
          }))}
        />
      )}
    </>
  );
}
