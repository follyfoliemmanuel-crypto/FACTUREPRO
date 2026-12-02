"use client";
import * as React from "react";
import { useFormStatus } from "react-dom";
import { Check, Copy, KeyRound, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { generateCodesAction, type GeneratedCodes } from "@/app/admin/(secure)/actions";
import { formatDateTime } from "@/lib/admin/format";

const selectCls = "h-11 w-full rounded-lg border border-input bg-card px-3 text-base sm:text-sm";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={pending} className="w-full sm:w-auto">
      <KeyRound /> Générer
    </Button>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = React.useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          window.setTimeout(() => setDone(false), 2000);
        } catch {
          /* presse-papiers indisponible : le code reste sélectionnable */
        }
      }}
    >
      {done ? <Check /> : <Copy />} {done ? "Copié" : "Copier"}
    </Button>
  );
}

export function CodeGenerator() {
  const [state, action] = React.useActionState<GeneratedCodes, FormData>(generateCodesAction, { ok: false });
  const [dismissed, setDismissed] = React.useState(false);
  const [prevState, setPrevState] = React.useState(state);
  if (prevState !== state) {
    setPrevState(state);
    setDismissed(false);
  }

  return (
    <div className="space-y-4">
      <form action={action} className="grid gap-3 sm:grid-cols-4 sm:items-end">
        <Field label="Nombre" htmlFor="count">
          <Input id="count" name="count" type="number" min={1} max={20} defaultValue={1} required />
        </Field>
        <Field label="Durée d'abonnement" htmlFor="duration">
          <select id="duration" name="duration" defaultValue="30" className={selectCls}>
            <option value="30">30 jours (1 mois)</option>
            <option value="60">60 jours</option>
            <option value="90">90 jours</option>
            <option value="180">180 jours</option>
            <option value="365">365 jours</option>
          </select>
        </Field>
        <Field label="Code valable" htmlFor="validity">
          <select id="validity" name="validity" defaultValue="30" className={selectCls}>
            <option value="7">7 jours</option>
            <option value="30">30 jours</option>
            <option value="90">90 jours</option>
          </select>
        </Field>
        <Field label="Note" htmlFor="note" optional>
          <Input id="note" name="note" maxLength={120} placeholder="Ex. paiement Flooz de Kossi" />
        </Field>
        <div className="sm:col-span-4">
          <Submit />
        </div>
      </form>
      {state.error && <p role="alert" className="text-sm font-medium text-destructive">{state.error}</p>}

      {state.ok && state.codes && !dismissed && (
        <div className="rounded-xl border-2 border-accent bg-accent/10 p-4" role="status">
          <p className="flex items-start gap-2 text-sm font-semibold">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            Copiez ces codes maintenant : ils ne seront plus jamais affichés (seule une empreinte est conservée).
          </p>
          <ul className="mt-3 space-y-2">
            {state.codes.map((c) => (
              <li key={c.code} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-card p-2.5">
                <span className="select-all font-mono text-base font-bold tracking-wider">{c.code}</span>
                <span className="text-xs text-muted-foreground">
                  {c.duration_days} jours · à utiliser avant le {formatDateTime(c.expires_at)}
                </span>
                <CopyButton text={c.code} label={`Copier le code ${c.code}`} />
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            {state.codes.length > 1 && (
              <CopyButton text={state.codes.map((c) => c.code).join("\n")} label="Copier tous les codes" />
            )}
            <Button type="button" size="sm" variant="ghost" onClick={() => setDismissed(true)}>
              J&apos;ai copié les codes, masquer
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
