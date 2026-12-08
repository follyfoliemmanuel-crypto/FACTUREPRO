import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/app-shell";
import { DocumentCustomizer } from "@/components/brand/document-customizer";
import { requireAccess } from "@/lib/auth/session";
import { listCustomUnits } from "@/lib/data/custom-units";
import { docSettingsOf } from "@/lib/documents/customization";

export const metadata: Metadata = { title: "Personnalisation des documents" };

export default async function DocumentCustomizationPage() {
  const { user, profile } = await requireAccess();
  const customUnits = await listCustomUnits(user.id);
  return (
    <div className="container max-w-6xl space-y-5 py-6 lg:py-10">
      <PageHeader title="Personnalisation des documents" description="Modèles, logo, couleurs, colonnes, textes, unités. Aperçu PDF temps réel. Nouveaux documents uniquement." />
      <DocumentCustomizer initial={docSettingsOf(profile.documentSettings)} customUnits={customUnits} />
    </div>
  );
}
