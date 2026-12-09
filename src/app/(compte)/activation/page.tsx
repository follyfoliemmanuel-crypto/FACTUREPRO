import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/auth/session";
import { getMyAvailableActivationCodes, myPayments } from "@/lib/data/subscription";
import { ActivationClient } from "./ui";

export const metadata: Metadata = { title: "Activation du compte" };

export default async function ActivationPage() {
  const { user, profile } = await requireUser("/activation");
  const [availableCodes, payments] = await Promise.all([
    getMyAvailableActivationCodes(user.id),
    myPayments(user.id, 5),
  ]);
  const endsAt = profile.subscriptionEndsAt ? new Date(profile.subscriptionEndsAt) : null;
  const now = new Date();
  const status: "none" | "active" | "expired" =
    !endsAt ? "none" : endsAt.getTime() > now.getTime() ? "active" : "expired";
  const pendingCount = payments.filter((p) => p.status === "pending").length;

  return (
    <div className="container max-w-[740px] space-y-6 py-5 lg:py-8">
      <PageHeader
        title="Activation de mon compte"
        description="Consultez votre code d'activation, activez votre abonnement ou déclarez un paiement Flooz / TMoney."
      />
      <ActivationClient
        initial={{
          status,
          endsAt: endsAt ? endsAt.toISOString() : null,
          pendingCount,
          availableCodes: availableCodes.map((c) => ({
            id: c.id,
            code: c.code,
            createdAt: c.createdAt.toISOString(),
            expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
          })),
        }}
      />
    </div>
  );
}
