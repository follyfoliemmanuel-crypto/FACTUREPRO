"use client";
import * as React from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { declarePaymentAction, redeemCodeAction, type FormResult } from "@/app/(compte)/abonnement/actions";
import { formatFCFA } from "@/lib/format";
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
  const [months, setMonths] = React.useState(1);
  const formRef = React.useRef<HTMLFormElement>(null);
  React.useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4">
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
            <span className="text-muted-foreground">{receivers[m] ? `Au ${receivers[m]}` : "Numéro communiqué par le support"}</span>
          </label>
        ))}
      </div>
      <Field label="Durée" htmlFor="months">
        <select
          id="months"
          name="months"
          value={months}
          onChange={(e) => setMonths(Number(e.target.value))}
          className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base sm:text-sm"
        >
          {[1, 2, 3, 6, 12].map((m) => (
            <option key={m} value={m}>
              {m} mois — {formatFCFA(m * 2000)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Référence de la transaction" htmlFor="reference" optional hint="Présente dans le SMS de confirmation.">
        <Input id="reference" name="reference" maxLength={60} autoComplete="off" />
      </Field>
      <Field label="Capture du paiement" htmlFor="proof" optional hint="Photo ou PDF, 4 Mo maximum.">
        <Input id="proof" name="proof" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="pt-2" />
      </Field>
      <Result state={state} />
      <Submit>Déclarer mon paiement</Submit>
      <p className="text-xs text-muted-foreground">
        Votre abonnement est activé après vérification du paiement par l&apos;équipe FACTURE PRO.
      </p>
    </form>
  );
}

export function RedeemCodeForm() {
  const [state, action] = React.useActionState<FormResult, FormData>(redeemCodeAction, {});
  return (
    <form action={action} className="space-y-4">
      <Field label="Code d'activation" htmlFor="code">
        <Input id="code" name="code" placeholder="FP-XXXX-XXXX-XXXX-XXXX" autoComplete="off" className="font-mono uppercase" maxLength={40} />
      </Field>
      <Result state={state} />
      <Submit>Activer</Submit>
    </form>
  );
}
