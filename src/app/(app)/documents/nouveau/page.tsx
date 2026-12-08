import type { Metadata } from "next";
import { DocumentEditor } from "@/components/documents/document-editor";
import { requireAccess } from "@/lib/auth/session";
import { listClients } from "@/lib/data/clients";
import { listCustomUnits } from "@/lib/data/custom-units";

export const metadata: Metadata = { title: "Nouveau document" };

export default async function NewDocumentPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { user } = await requireAccess("/documents/nouveau");
  const type = (await searchParams).type === "facture" ? "facture" : "devis";
  const [clientRows, customUnits] = await Promise.all([listClients(user.id), listCustomUnits(user.id)]);
  const clients = clientRows.map((c) => ({ id: c.id, name: c.name, phone: c.phone, neighborhood: c.neighborhood }));
  // La clé force un formulaire neuf quand on passe de « Nouveau devis » à « Nouvelle facture ».
  return <DocumentEditor key={type} initialType={type} clients={clients} customUnits={customUnits} />;
}
