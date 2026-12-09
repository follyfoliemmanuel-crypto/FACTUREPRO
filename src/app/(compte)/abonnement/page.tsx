import type { Metadata } from "next";
import Link from "next/link";
import { Check, KeyRound } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DeclarePaymentForm, RedeemCodeForm } from "@/components/subscription/subscription-forms";
import { CopyCodeButton } from "@/components/subscription/copy-code-button";
import { StatusBadge } from "@/components/admin/status-badge";
import { requireUser } from "@/lib/auth/session";
import { getMyAvailableActivationCodes, myPayments } from "@/lib/data/subscription";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/dates";
import { formatFCFA } from "@/lib/format";
import { SUBSCRIPTION_DURATION_DAYS, SUBSCRIPTION_PRICE_LABEL } from "@/lib/subscription";

export const metadata: Metadata = { title: "Abonnement" };

export default async function SubscriptionPage() {
  const { user, profile, access } = await requireUser("/abonnement");
  const [payments, availableCodes] = await Promise.all([myPayments(user.id), getMyAvailableActivationCodes(user.id)]);
  const receivers = { flooz: process.env.PAYMENT_FLOOZ_NUMBER ?? "", tmoney: process.env.PAYMENT_TMONEY_NUMBER ?? "" };
  const end = profile.subscriptionEndsAt;
  const state = profile.role === "admin" ? "admin" : access ? "active" : end ? "expired" : "none";

  return (
    <div data-guide="subscription-page" className="container max-w-4xl space-y-5 py-6 lg:py-10">
      <PageHeader title="Abonnement" description={`Une seule formule : ${SUBSCRIPTION_PRICE_LABEL} par mois, tout inclus.`} />

      <Card data-guide="subscription-status">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Statut <StatusBadge state={state} />
          </CardTitle>
          <CardDescription>
            {state === "admin"
              ? "Compte administrateur : accès complet sans abonnement."
              : state === "active"
                ? `Actif jusqu'au ${formatDate(end)}. Vous pouvez renouveler à l'avance : les jours s'ajoutent.`
                : state === "expired"
                  ? `Expiré depuis le ${formatDate(end)}. Renouvelez pour retrouver vos documents.`
                  : "Aucun abonnement pour le moment. Activez-le pour créer vos devis et factures."}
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

      {availableCodes.length > 0 && (
        <Card className="border-primary/30 bg-primary/[0.03]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="size-4 text-primary" /> Mes activations ({availableCodes.length})
            </CardTitle>
            <CardDescription>
              Votre code est disponible directement ici. Copiez-le ou activez-le depuis votre page Activation.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {availableCodes.map((c) => (
              <div key={c.id} className="flex flex-col gap-3 rounded-lg border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="select-all break-all font-mono text-base font-bold tracking-wider">{c.code}</p>
                  <p className="text-xs text-muted-foreground">
                    Généré le {formatDate(c.createdAt)} ·{" "}
                    {c.expiresAt ? `valable jusqu'au ${formatDate(c.expiresAt)}` : "sans expiration"}
                  </p>
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  <CopyCodeButton code={c.code} label="Copier le code" />
                  <Link href="/activation" className={cn(buttonVariants({ size: "sm" }))}>
                    Activer
                  </Link>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div data-guide="subscription-actions" className="grid gap-5 lg:grid-cols-2">
        <Card data-guide="subscription-payment">
          <CardHeader>
            <CardTitle>1. Payer par Mobile Money</CardTitle>
            <CardDescription>
              Envoyez {SUBSCRIPTION_PRICE_LABEL} ({SUBSCRIPTION_DURATION_DAYS} jours), puis déclarez votre paiement.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DeclarePaymentForm receivers={receivers} />
          </CardContent>
        </Card>
        <Card data-guide="subscription-code">
          <CardHeader>
            <CardTitle>2. Ou saisir un code d&apos;activation</CardTitle>
            <CardDescription>Code remis par FACTURE PRO.</CardDescription>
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
                      {formatFCFA(p.amount)} · {p.method === "flooz" ? "Flooz" : "TMoney"}
                    </p>
                    <p className="text-muted-foreground">
                      {formatDate(p.createdAt, true)} · Réf. {p.reference}
                    </p>
                    {p.status === "rejected" && p.reviewNote && <p className="text-destructive">Motif : {p.reviewNote}</p>}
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
