import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { EmptyState, PhaseNotice } from "@/components/layout/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Clients" };

export default function ClientsPage() {
  return (
    <div className="container max-w-5xl space-y-5 py-6 lg:py-10">
      <PageHeader title="Clients" description="Votre carnet de clients et leur historique." />
      <PhaseNotice phase={4}>
        L&apos;ajout, la modification, la recherche et la fiche client arrivent avec la base de données (phases 3-4).
        En attendant, vous pouvez saisir le nom et le téléphone du client directement dans le devis ou la facture.
      </PhaseNotice>
      <EmptyState
        icon={Users}
        title="Aucun client enregistré"
        description="Les numéros togolais (8 chiffres, avec ou sans +228) sont déjà vérifiés et normalisés pour WhatsApp dans l'éditeur de documents."
      >
        <Link href="/documents/nouveau" className={cn(buttonVariants())}>
          Créer un document
        </Link>
      </EmptyState>
    </div>
  );
}
