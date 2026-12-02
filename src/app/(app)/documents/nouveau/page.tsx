import type { Metadata } from "next";
import { DocumentEditor } from "@/components/documents/document-editor";

export const metadata: Metadata = { title: "Nouveau document" };

export default async function NewDocumentPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const type = (await searchParams).type === "facture" ? "facture" : "devis";
  // La clé force un formulaire neuf quand on passe de « Nouveau devis » à « Nouvelle facture ».
  return <DocumentEditor key={type} initialType={type} />;
}
