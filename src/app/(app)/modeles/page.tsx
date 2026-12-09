import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/app-shell";
import { TemplateLibrary } from "@/components/brand/template-library";

export const metadata: Metadata = { title: "Modèles de documents" };

export default function ModelesPage() {
  return (
    <div className="container max-w-6xl space-y-6 py-6 lg:py-10">
      <PageHeader
        title="Modèles de documents"
        description="Choisissez un modèle adapté à votre métier. Vos couleurs et votre logo s'appliquent automatiquement."
      />
      <TemplateLibrary />
    </div>
  );
}
