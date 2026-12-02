import type { Metadata } from "next";
import { Check } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DeclarePaymentForm, RedeemCodeForm } from "@/components/subscription/subscription-forms";
import { StatusBadge } from "@/components/admin/status-badge";
import { requireUser } from "@/lib/auth/guards";
import { dbRows } from "@/lib/db/server";
import { formatDateTime } from "@/lib/admin/format";
import { formatFCFA } from "@/lib/format";
import { SUBSCRIPTION_DURATION_DAYS, SUBSCRIPTION_PRICE_LABEL } from "@/lib/subscription";

export const metadata: Metadata = { title: "Abonnement" };
export const dynamic = "force-dynamic";

interface MyPayment {
  id: string;
  method: string;
  amount_declared: number;
  months: number;
  reference: string | null;
  status: string;
  declared_at: string;
  rejection_reason: string | null;
}

export default async function SubscriptionPage() {
  const { user, access } = await requireUser("/abonnement");
  const payments = await dbRows<MyPayment>({ userId: user.id }, "app.my_payments");
  const receivers = {
    flooz: process.env.PAYMENT_FLOOZ_NUMBER ?? "",
    tmoney: process.env.PAYMENT_TMONEY_NUMBER ?? "",
  };

  return (
    <div className="container max-w-4xl space-y-5 py-6 lg:py-10">
      <PageHeader title="Abonnement" description={`Une seule formule : ${SUBSCRIPTION_PRICE_LABEL} par mois, tout inclus.`} />

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Statut <StatusBadge state={access.role === "admin" ? "admin" : access.subscription_state ?? "pending"} />
          </CardTitle>
          <CardDescription>
            {access.role === "admin"
              ? "Compte administrateur : accès complet sans abonnement."
              : access.subscription_state === "active"
                ? `Actif jusqu'au ${formatDateTime(access.subscription_end ?? null)}.`
                : access.subscription_state === "expired"
                  ? `Expiré depuis le ${formatDateTime(access.subscription_end ?? null)}. Renouvelez pour continuer.`
                  : access.subscription_state === "disabled"
                    ? "Abonnement désactivé par l'administration. Contactez le support."
                    : "Aucun abonnement actif pour le moment."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
            {["Devis et factures illimités", "Clients et historique", "PDF et partage WhatsApp", "Design à vos couleurs"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Check className="size-4 text-success" /> {t}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>1. Payer par Mobile Money</CardTitle>
            <CardDescription>
              Envoyez {SUBSCRIPTION_PRICE_LABEL} par mois ({SUBSCRIPTION_DURATION_DAYS} jours), puis déclarez votre paiement.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DeclarePaymentForm receivers={receivers} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>2. Ou saisir un code d&apos;activation</CardTitle>
            <CardDescription>Code reçu de FACTURE PRO après vérification de votre paiement.</CardDescription>
          </CardHeader>
          <CardContent>
            <RedeemCodeForm />
          </CardContent>
        </Card>
      </div>

      {payments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Mes paiements déclarés</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <p className="font-semibold">
                      {formatFCFA(p.amount_declared)} · {p.method === "flooz" ? "Flooz" : "TMoney"}
                    </p>
                    <p className="text-muted-foreground">
                      {formatDateTime(p.declared_at)}
                      {p.reference ? ` · Réf. ${p.reference}` : ""}
                    </p>
                    {p.rejection_reason && <p className="text-destructive">Motif : {p.rejection_reason}</p>}
                  </div>
                  <StatusBadge state={p.status} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
