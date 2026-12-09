import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { EmptyState } from "@/components/layout/empty-state";
import { DocumentList } from "@/components/documents/document-list";
import { buttonVariants } from "@/components/ui/button";
import { requireAccess } from "@/lib/auth/session";
import { listDocuments } from "@/lib/data/documents";
import { formatDate } from "@/lib/dates";
import type { DocumentStatus } from "@/lib/documents/status";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Documents" };

const FILTERS: { label: string; type?: "devis" | "facture"; status?: DocumentStatus }[] = [
  { label: "Tous" },
  { label: "Devis", type: "devis" },
  { label: "Factures", type: "facture" },
  { label: "À encaisser", type: "facture", status: "envoye" },
  { label: "Payées", type: "facture", status: "paye" },
  { label: "Devis acceptés", type: "devis", status: "accepte" },
];

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { user } = await requireAccess("/documents");
  const index = Math.max(0, Math.min(FILTERS.length - 1, Number((await searchParams).f) || 0));
  const filter = FILTERS[index];
  const docs = await listDocuments(user.id, { type: filter.type, status: filter.status });

  return (
    <div data-guide="documents-page" className="container max-w-5xl space-y-5 py-6 lg:py-10">
      <PageHeader
        title="Documents"
        description="Tous vos devis et factures."
        actions={
          <Link href="/documents/nouveau" className={cn(buttonVariants())}>
            <Plus /> Nouveau document
          </Link>
        }
      />
      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Filtrer les documents">
        {FILTERS.map((f, i) => (
          <Link
            key={f.label}
            href={i ? `/documents?f=${i}` : "/documents"}
            aria-current={i === index ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium",
              i === index ? "border-primary/30 bg-primary/10 text-primary" : "hover:bg-secondary",
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {docs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={index ? "Aucun document dans cette catégorie" : "Aucun document pour le moment"}
          description="Créez un devis ou une facture : il sera numéroté et conservé ici."
        >
          <Link href="/documents/nouveau?type=devis" className={cn(buttonVariants())}>
            Créer un devis
          </Link>
          <Link href="/documents/nouveau?type=facture" className={cn(buttonVariants({ variant: "outline" }))}>
            Créer une facture
          </Link>
        </EmptyState>
      ) : (
        <DocumentList
          docs={docs.map((d) => ({
            id: d.id,
            type: d.type,
            numero: d.numero,
            status: d.status,
            clientName: d.client.name,
            date: formatDate(d.issueDate),
            total: d.total,
          }))}
        />
      )}
    </div>
  );
}
