import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { EmptyState, PhaseNotice } from "@/components/layout/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Documents" };

const FILTERS = ["Tous", "Devis", "Factures", "Payés", "En attente", "Acceptés", "Refusés", "Annulés"];

export default function DocumentsPage() {
  return (
    <div className="container max-w-6xl space-y-5 py-6 lg:py-10">
      <PageHeader
        title="Documents"
        description="Tous vos devis et factures."
        actions={
          <Link href="/documents/nouveau" className={cn(buttonVariants())}>
            <Plus /> Nouveau document
          </Link>
        }
      />
      <PhaseNotice phase={5}>
        L&apos;historique, les filtres et la recherche s&apos;activeront dès que les documents seront enregistrés dans
        Supabase (phases 3 à 5). Pour l&apos;instant, un document créé peut être téléchargé en PDF et envoyé, mais il
        n&apos;est pas conservé.
      </PhaseNotice>
      {/* Aperçu des futurs filtres, volontairement non cliquables (aucun bouton factice). */}
      <div className="flex gap-2 overflow-x-auto pb-1" aria-hidden>
        {FILTERS.map((f, i) => (
          <span
            key={f}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium",
              i === 0 ? "border-primary/30 bg-primary/10 text-primary" : "text-muted-foreground/60",
            )}
          >
            {f}
          </span>
        ))}
      </div>
      <EmptyState
        icon={FileText}
        title="Aucun document enregistré"
        description="Créez votre premier devis ou votre première facture : aperçu, PDF et envoi WhatsApp fonctionnent déjà."
      >
        <Link href="/documents/nouveau?type=devis" className={cn(buttonVariants())}>
          Créer un devis
        </Link>
        <Link href="/documents/nouveau?type=facture" className={cn(buttonVariants({ variant: "outline" }))}>
          Créer une facture
        </Link>
      </EmptyState>
    </div>
  );
}
