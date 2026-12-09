import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/app-shell";
import { BrandStudio } from "@/components/brand/brand-studio";

export const metadata: Metadata = { title: "Design des documents" };

export default function DesignPage() {
  return (
    <div data-guide="design-page" className="container max-w-6xl space-y-5 py-6 lg:py-10">
      <PageHeader
        title="Design des documents"
        description="Smart Brand Design : vos devis et factures prennent automatiquement les couleurs de votre logo."
      />
      <BrandStudio />
    </div>
  );
}
