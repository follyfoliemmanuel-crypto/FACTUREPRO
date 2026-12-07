"use client";
import * as React from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { declarePaymentAction, redeemCodeAction, type FormResult } from "@/app/(compte)/abonnement/actions";
import { SUBSCRIPTION_PRICE_LABEL } from "@/lib/subscription";
import { cn } from "@/lib/utils";

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="w-full" loading={pending}>
      {children}
    </Button>
  );
}

function Result({ state }: { state: FormResult }) {
  if (state.error) return <p role="alert" className="text-sm font-medium text-destructive">{state.error}</p>;
  if (state.message) return <p role="status" className="text-sm font-medium text-success">{state.message}</p>;
  return null;
}

export function DeclarePaymentForm({ receivers }: { receivers: { flooz: string; tmoney: string } }) {
  const [state, action] = React.useActionState<FormResult, FormData>(declarePaymentAction, {});
  const [method, setMethod] = React.useState<"flooz" | "tmoney">("flooz");
  return (
    <form key={state.ok ? state.message : "form"} action={action} className="space-y-4">
      <div role="radiogroup" aria-label="Moyen de paiement" className="grid grid-cols-2 gap-2">
        {(["flooz", "tmoney"] as const).map((m) => (
          <label
            key={m}
            className={cn(
              "flex cursor-pointer flex-col rounded-xl border p-3 text-sm transition-colors",
              method === m ? "border-primary bg-primary/5" : "hover:bg-secondary",
            )}
          >
            <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} className="sr-only" />
            <span className="font-bold">{m === "flooz" ? "Flooz" : "TMoney"}</span>
            <span className="text-muted-foreground">{receivers[m] ? `Envoyez ${SUBSCRIPTION_PRICE_LABEL} au ${receivers[m]}` : "Numéro communiqué par le support"}</span>
          </label>
        ))}
      </div>
      <Field label="Numéro qui a payé" htmlFor="phone">
        <Input id="phone" name="phone" type="tel" inputMode="tel" placeholder="90 12 34 56" required />
      </Field>
      <Field label="Référence de la transaction (facultative)" htmlFor="reference" hint="Si vous l'avez sous la main ; le numéro qui a payé reste obligatoire.">
        <Input id="reference" name="reference" maxLength={40} autoComplete="off" className="uppercase" />
      </Field>
      <Result state={state} />
      <Submit>Déclarer mon paiement</Submit>
      <p className="text-xs text-muted-foreground">
        Votre abonnement d&apos;un mois est activé dès que l&apos;équipe FACTURE PRO a vérifié le paiement.
      </p>
    </form>
  );
}

export function RedeemCodeForm() {
  const [state, action] = React.useActionState<FormResult, FormData>(redeemCodeAction, {});
  if (state.ok) {
    return (
      <div className="space-y-3">
        <Result state={state} />
        <Link href="/tableau-de-bord" className={cn(buttonVariants(), "w-full")}>
          Ouvrir mon espace
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <Field label="Code d'activation" htmlFor="code">
        <Input id="code" name="code" placeholder="FP-XXXX-XXXX-XXXX" autoComplete="off" className="font-mono uppercase" maxLength={30} required />
      </Field>
      <Result state={state} />
      <Submit>Activer</Submit>
    </form>
  );
}
