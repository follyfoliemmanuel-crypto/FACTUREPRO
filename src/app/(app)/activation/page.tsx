import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/app-shell";
import { requireAccess } from "@/lib/auth/session";
import { ActivationClient } from "./ui";

export const metadata: Metadata = { title: "Activation du compte" };

export default async function ActivationPage() {
  const { profile } = await requireAccess();
  const endsAt = profile.subscriptionEndsAt ? new Date(profile.subscriptionEndsAt) : null;
  const status: "none" | "active" | "expired" =
    !endsAt ? "none" : endsAt.getTime() > Date.now() ? "active" : "expired";
  return (
    <div className="container max-w-[700px] space-y-6 py-5 lg:py-8">
      <PageHeader
        title="Activation de mon compte"
        description="Activez ou prolongez votre abonnement avec un code reçu de l'administration."
      />
      <ActivationClient
        initial={{
          status,
          endsAt: endsAt ? endsAt.toISOString() : null,
        }}
      />
    </div>
  );
}
