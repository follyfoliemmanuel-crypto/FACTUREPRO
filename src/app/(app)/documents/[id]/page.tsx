import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentEditor } from "@/components/documents/document-editor";
import { requireAccess } from "@/lib/auth/session";
import { listClients } from "@/lib/data/clients";
import { getDocument } from "@/lib/data/documents";

export const metadata: Metadata = { title: "Document" };

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireAccess(`/documents/${id}`);
  const doc = await getDocument(user.id, id);
  if (!doc) notFound();
  const clients = (await listClients(user.id)).map((c) => ({ id: c.id, name: c.name, phone: c.phone, neighborhood: c.neighborhood }));
  return (
    <DocumentEditor
      key={doc.id}
      initialType={doc.type}
      clients={clients}
      existing={{
        id: doc.id,
        numero: doc.numero,
        type: doc.type,
        date: doc.issueDate,
        clientId: doc.clientId,
        client: doc.client,
        items: doc.items,
        discount: doc.discount,
        notes: doc.notes,
      }}
    />
  );
}
