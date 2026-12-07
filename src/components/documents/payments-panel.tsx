"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Banknote, Download, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { addPaymentAction, deletePaymentAction } from "@/app/(app)/actions";
import { PAYMENT_METHOD_LABEL } from "@/lib/data/payments-labels";
import { formatFCFA, todayIso } from "@/lib/format";
import type { PaymentMethod } from "@/db/schema";

export interface PaymentView {
  id: string;
  amount: number;
  method: PaymentMethod;
  paidAt: string;
  reference: string;
  note: string;
  hasProof: boolean;
}

export function PaymentsPanel({
  documentId,
  total,
  paid,
  initial,
}: {
  documentId: string;
  total: number;
  paid: number;
  initial: PaymentView[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [payments, setPayments] = React.useState(initial);
  const [paidTotal, setPaidTotal] = React.useState(paid);
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [amount, setAmount] = React.useState("");
  const [method, setMethod] = React.useState<PaymentMethod>("espece");
  const [paidAt, setPaidAt] = React.useState(todayIso());
  const [reference, setReference] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const remaining = Math.max(0, total - paidTotal);
  const ratio = total > 0 ? Math.min(100, Math.round((paidTotal / total) * 100)) : 0;

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const res = await addPaymentAction({
        documentId,
        amount: Number(amount.replace(/\s/g, "").replace(",", ".")),
        method,
        paidAt,
        reference,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast({
        kind: "success",
        title: "Règlement enregistré",
        description: res.remaining > 0 ? `Reste ${formatFCFA(res.remaining)} à encaisser.` : "Facture entièrement payée.",
      });
      setAmount("");
      setReference("");
      setOpen(false);
      router.refresh();
    } catch {
      setError("Connexion perdue : le règlement n'a pas été enregistré.");
    } finally {
      setPending(false);
    }
  }

  async function remove(id: string) {
    if (pending) return;
    setPending(true);
    try {
      const res = await deletePaymentAction(id);
      if (!res.ok) {
        toast({ kind: "error", title: "Suppression impossible", description: res.error });
        return;
      }
      setPayments((list) => {
        const removed = list.find((p) => p.id === id);
        if (removed) setPaidTotal((v) => Math.max(0, v - removed.amount));
        return list.filter((p) => p.id !== id);
      });
      toast({ kind: "success", title: "Règlement supprimé" });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="container max-w-[1400px] pb-8">
      <div className="rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-display font-bold">
              <Banknote className="size-4 text-primary" /> Règlements
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Encaissé : <span className="tabular font-semibold text-foreground">{formatFCFA(paidTotal)}</span> sur{" "}
              <span className="tabular font-semibold text-foreground">{formatFCFA(total)}</span>
              {remaining > 0 ? ` · reste ${formatFCFA(remaining)}` : " · soldée"}
            </p>
          </div>
          <Button type="button" size="sm" variant={open ? "secondary" : "default"} onClick={() => setOpen((v) => !v)} disabled={remaining === 0}>
            <Plus /> Ajouter un règlement
          </Button>
        </div>

        <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuenow={ratio} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-success transition-all" style={{ width: `${ratio}%` }} />
        </div>

        {open && remaining > 0 && (
          <form onSubmit={add} className="mt-4 grid gap-3 rounded-lg border bg-background/60 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Montant (FCFA)" htmlFor="pay-amount">
              <Input
                id="pay-amount"
                inputMode="numeric"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={String(remaining)}
                className="tabular"
              />
            </Field>
            <Field label="Moyen" htmlFor="pay-method">
              <select
                id="pay-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="flex h-11 w-full rounded-lg border border-input bg-card px-3 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date" htmlFor="pay-date">
              <Input id="pay-date" type="date" value={paidAt} max={todayIso()} onChange={(e) => setPaidAt(e.target.value)} required />
            </Field>
            <Field label="Référence" htmlFor="pay-ref" optional hint="N° Flooz/TMoney, chèque…">
              <Input id="pay-ref" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} />
            </Field>
            <div className="sm:col-span-2 lg:col-span-4">
              {error && (
                <p role="alert" className="mb-2 text-sm font-medium text-destructive">
                  {error}
                </p>
              )}
              <Button type="submit" size="sm" loading={pending}>
                Enregistrer le règlement
              </Button>
            </div>
          </form>
        )}

        {payments.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Aucun règlement enregistré pour cette facture.</p>
        ) : (
          <ul className="mt-3 divide-y">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <span className="tabular min-w-24 font-semibold">{formatFCFA(p.amount)}</span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium">{PAYMENT_METHOD_LABEL[p.method]}</span>
                <span className="text-muted-foreground">{p.paidAt}</span>
                {p.reference && <span className="text-muted-foreground">· {p.reference}</span>}
                <span className="flex-1" />
                <a
                  href={`/documents/${documentId}/recus/${p.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <Download className="size-3.5" /> Reçu PDF
                </a>
                <Button type="button" variant="ghost" size="icon" onClick={() => remove(p.id)} disabled={pending} aria-label="Supprimer ce règlement">
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[11px] text-muted-foreground">
          Un règlement partiel laisse la facture ouverte. Dès que le total est atteint, la facture passe automatiquement en « payée ».
        </p>
      </div>
    </div>
  );
}
