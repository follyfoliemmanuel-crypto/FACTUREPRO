import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/app-shell";
import { CompanyForm } from "@/components/company/company-form";

export const metadata: Metadata = { title: "Mon entreprise" };

export default function CompanyPage() {
  return (
    <div className="container max-w-6xl space-y-5 py-6 lg:py-10">
      <PageHeader title="Mon entreprise" description="Votre identité sur chaque devis et facture." />
      <CompanyForm />
    </div>
  );
}
