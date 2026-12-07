"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Paperclip, Plus, Receipt, Trash2, TrendingDown, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { deleteExpenseAction, saveExpenseAction, uploadExpenseReceiptAction } from "@/app/(app)/actions";
import { formatFCFA, todayIso } from "@/lib/format";
import { formatDate } from "@/lib/dates";
import type { ExpenseCategory } from "@/db/schema";

export interface ExpenseItem {
  id: string;
  label: string;
  category: ExpenseCategory;
  amount: number;
  spentAt: string;
  note: string;
  hasReceipt: boolean;
}

export interface ExpenseSummaryView {
  month: number;
  previousMonth: number;
  total: number;
  byCategory: { category: ExpenseCategory; amount: number }[];
}

const CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  achat: "Achat de marchandises",
  transport: "Transport",
  salaire: "Salaire",
  loyer: "Loyer",
  energie: "Énergie / eau",
  communication: "Téléphone / internet",
  impots: "Impôts et taxes",
  autre: "Autre",
};

export function ExpenseManager({
  initial,
  summary,
  revenueMonth,
}: {
  initial: ExpenseItem[];
  summary: ExpenseSummaryView;
  revenueMonth: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [label, setLabel] = React.useState("");
  const [category, setCategory] = React.useState<ExpenseCategory>("achat");
  const [amount, setAmount] = React.useState("");
  const [spentAt, setSpentAt] = React.useState(todayIso());
  const [note, setNote] = React.useState("");
  const [file, setFile] = React.useState<File | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const fileRef = React.useRef<HTMLInputElement>(null);

  const benefit = revenueMonth - summary.month;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setErrors({});
    try {
      let receiptKey: string | undefined;
      if (file) {
        const fd = new FormData();
        fd.set("file", file);
        const up = await uploadExpenseReceiptAction(fd);
        if (!up.ok) {
          setErrors({ file: up.error });
          return;
        }
        receiptKey = up.key;
      }
      const res = await saveExpenseAction({
        label,
        category,
        amount: Number(amount.replace(/\s/g, "").replace(",", ".")),
        spentAt,
        note,
        receiptKey,
      });
      if (!res.ok) {
        setErrors(res.errors ?? {});
        if (!res.errors) toast({ kind: "error", title: "Non enregistré", description: res.error });
        return;
      }
      toast({ kind: "success", title: "Dépense enregistrée" });
      setLabel("");
      setAmount("");
      setNote("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      setOpen(false);
      router.refresh();
    } catch {
      toast({ kind: "error", title: "Connexion perdue", description: "La dépense n'a pas été enregistrée." });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <TrendingDown className="size-3.5" /> Dépenses ce mois
          </p>
          <p className="tabular mt-1 font-display text-xl font-extrabold">{formatFCFA(summary.month)}</p>
          <p className="text-xs text-muted-foreground">
            {summary.previousMonth > 0
              ? `Mois précédent : ${formatFCFA(summary.previousMonth)}`
              : "Aucune dépense le mois précédent"}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Wallet className="size-3.5" /> Bénéfice estimé
          </p>
          <p className={benefit >= 0 ? "tabular mt-1 font-display text-xl font-extrabold text-success" : "tabular mt-1 font-display text-xl font-extrabold text-destructive"}>
            {formatFCFA(benefit)}
          </p>
          <p className="text-xs text-muted-foreground">Encaissements du mois − dépenses du mois</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Receipt className="size-3.5" /> Dépenses enregistrées
          </p>
          <p className="tabular mt-1 font-display text-xl font-extrabold">{formatFCFA(summary.total)}</p>
          <p className="text-xs text-muted-foreground">{initial.length} écriture{initial.length > 1 ? "s" : ""} affichée{initial.length > 1 ? "s" : ""}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold">Dépenses</h2>
          <p className="text-sm text-muted-foreground">Achats, transport, salaires, loyer… avec justificatif facultatif.</p>
        </div>
        <Button type="button" onClick={() => setOpen((v) => !v)} variant={open ? "secondary" : "default"}>
          <Plus /> Nouvelle dépense
        </Button>
      </div>

      {open && (
        <form onSubmit={submit} className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3" noValidate>
          <Field label="Libellé" htmlFor="exp-label" error={errors.label} className="sm:col-span-2">
            <Input id="exp-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={160} required placeholder="Ex. Sacs de ciment" />
          </Field>
          <Field label="Montant (FCFA)" htmlFor="exp-amount" error={errors.amount}>
            <Input id="exp-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className="tabular" required placeholder="0" />
          </Field>
          <Field label="Catégorie" htmlFor="exp-category" error={errors.category}>
            <select
              id="exp-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="flex h-11 w-full rounded-lg border border-input bg-card px-3 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {(Object.keys(CATEGORY_LABEL) as ExpenseCategory[]).map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date" htmlFor="exp-date" error={errors.spentAt}>
            <Input id="exp-date" type="date" value={spentAt} max={todayIso()} onChange={(e) => setSpentAt(e.target.value)} required />
          </Field>
          <Field label="Justificatif" htmlFor="exp-file" optional error={errors.file} hint="Photo ou PDF, 5 Mo maximum.">
            <Input
              id="exp-file"
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="h-11 py-1.5"
            />
          </Field>
          <Field label="Note" htmlFor="exp-note" optional className="sm:col-span-2">
            <Textarea id="exp-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </Field>
          <div className="flex items-end">
            <Button type="submit" loading={pending}>
              Enregistrer
            </Button>
          </div>
        </form>
      )}

      <div className="rounded-xl border bg-card">
        {initial.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">
            Aucune dépense enregistrée. Ajoutez vos achats pour connaître votre bénéfice réel.
          </p>
        ) : (
          <ul className="divide-y">
            {initial.map((ex) => (
              <li key={ex.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium">{CATEGORY_LABEL[ex.category]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{ex.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatDate(ex.spentAt)}
                    {ex.note ? ` · ${ex.note}` : ""}
                  </span>
                </span>
                <span className="tabular font-semibold">{formatFCFA(ex.amount)}</span>
                {ex.hasReceipt && (
                  <a href={`/depenses/justificatif/${ex.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                    <Paperclip className="size-3.5" /> Justificatif
                  </a>
                )}
                <ConfirmAction
                  trigger={<Trash2 />}
                  triggerVariant="ghost"
                  title="Supprimer cette dépense ?"
                  description={<span>« {ex.label} » sera retirée des calculs. Le justificatif stocké sera supprimé.</span>}
                  confirmLabel="Supprimer"
                  destructive
                  successMessage="Dépense supprimée"
                  run={() => deleteExpenseAction(ex.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {summary.byCategory.length > 0 && (
        <div className="rounded-xl border bg-card p-4">
          <p className="font-display text-sm font-bold">Répartition du mois</p>
          <ul className="mt-2 space-y-1.5">
            {summary.byCategory.map((c) => {
              const pct = summary.month > 0 ? Math.round((c.amount / summary.month) * 100) : 0;
              return (
                <li key={c.category} className="text-sm">
                  <div className="flex justify-between">
                    <span>{CATEGORY_LABEL[c.category]}</span>
                    <span className="tabular font-semibold">{formatFCFA(c.amount)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
