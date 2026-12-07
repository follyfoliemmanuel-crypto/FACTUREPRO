import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Banknote, MessageCircle, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { requireAccess } from "@/lib/auth/session";
import { companyOf } from "@/lib/data/profile";
import { expenseSummary, monthlyExpenses } from "@/lib/data/expenses";
import { listUnpaidInvoices, monthlyRevenue } from "@/lib/data/payments";
import { formatFCFA } from "@/lib/format";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Rapports" };
export const dynamic = "force-dynamic";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** "2026-07" -> "juil. 2026". */
function monthLabel(value: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m) return value;
  return `${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

export default async function ReportsPage() {
  const { user, profile } = await requireAccess("/rapports");
  const [revenue, expenses, summary, unpaid, company] = await Promise.all([
    monthlyRevenue(user.id, 12),
    monthlyExpenses(user.id, 12),
    expenseSummary(user.id),
    listUnpaidInvoices(user.id, 50),
    companyOf(profile),
  ]);

  const months = revenue.map((r, i) => ({
    month: r.month,
    revenue: r.amount,
    expenses: expenses[i]?.amount ?? 0,
  }));
  const benefit = summary.month > 0 || revenue.length > 0 ? (months.at(-1)?.revenue ?? 0) - summary.month : 0;
  const outstanding = unpaid.reduce((sum, u) => sum + u.remaining, 0);
  const maxBar = Math.max(1, ...months.map((m) => Math.max(m.revenue, m.expenses)));

  return (
    <div className="container max-w-[1400px] space-y-5 py-5 lg:py-8">
      <PageHeader
        title="Rapports"
        description="Encaissements et dépenses réels enregistrés dans FACTURE PRO, sans estimation."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <TrendingUp className="size-3.5" /> Encaissé ce mois
          </p>
          <p className="tabular mt-1 font-display text-xl font-extrabold">{formatFCFA(months.at(-1)?.revenue ?? 0)}</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <TrendingDown className="size-3.5" /> Dépenses ce mois
          </p>
          <p className="tabular mt-1 font-display text-xl font-extrabold">{formatFCFA(summary.month)}</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Wallet className="size-3.5" /> Bénéfice du mois
          </p>
          <p className={benefit >= 0 ? "tabular mt-1 font-display text-xl font-extrabold text-success" : "tabular mt-1 font-display text-xl font-extrabold text-destructive"}>
            {formatFCFA(benefit)}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Banknote className="size-3.5" /> Reste à encaisser
          </p>
          <p className="tabular mt-1 font-display text-xl font-extrabold">{formatFCFA(outstanding)}</p>
          <p className="text-xs text-muted-foreground">{unpaid.length} facture{unpaid.length > 1 ? "s" : ""} non soldée{unpaid.length > 1 ? "s" : ""}</p>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-xl border bg-card p-4">
          <h2 className="font-display text-[15px] font-bold">12 derniers mois</h2>
          <p className="mb-3 text-xs text-muted-foreground">Encaissements réels et dépenses enregistrées.</p>
          {months.every((m) => m.revenue === 0 && m.expenses === 0) ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Aucun mouvement enregistré.</p>
          ) : (
            <ul className="space-y-2.5">
              {months.map((m) => {
                const diff = m.revenue - m.expenses;
                return (
                  <li key={m.month}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="w-20 shrink-0 text-xs font-medium text-muted-foreground">{monthLabel(m.month)}</span>
                      <span className="tabular flex-1 text-right text-xs">
                        <span className="font-semibold text-success">{formatFCFA(m.revenue)}</span>
                        <span className="text-muted-foreground"> / </span>
                        <span className="font-semibold text-destructive">{formatFCFA(m.expenses)}</span>
                      </span>
                      <span className={diff >= 0 ? "tabular w-28 text-right text-xs font-semibold" : "tabular w-28 text-right text-xs font-semibold text-destructive"}>
                        {diff >= 0 ? "+" : ""}
                        {formatFCFA(diff)}
                      </span>
                    </div>
                    <div className="mt-1 flex gap-1">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                        <div className="h-full rounded-full bg-success" style={{ width: `${Math.round((m.revenue / maxBar) * 100)}%` }} />
                      </div>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                        <div className="h-full rounded-full bg-destructive/70" style={{ width: `${Math.round((m.expenses / maxBar) * 100)}%` }} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[15px] font-bold">Factures à relancer</h2>
              <p className="text-xs text-muted-foreground">Les plus en retard d&apos;abord. Message prérempli, vous validez l&apos;envoi.</p>
            </div>
            <Link href="/documents" className="text-xs font-semibold text-primary hover:underline">
              Documents
            </Link>
          </div>
          {unpaid.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Aucune facture en attente de règlement. 🎉</p>
          ) : (
            <ul className="mt-3 divide-y">
              {unpaid.map((u) => {
                const message = [
                  `Bonjour ${u.clientName || ""},`.replace(" ,", ","),
                  "",
                  `Nous vous rappelons que la facture n° ${u.numero} du ${u.issueDate} reste à régler.`,
                  `Montant restant : ${formatFCFA(u.remaining).replace(/\u00a0/g, " ")}.`,
                  u.dueDate ? `Échéance : ${u.dueDate}.` : "",
                  "",
                  `Merci de votre confiance.`,
                  company.name || "Notre entreprise",
                ]
                  .filter((line) => line !== "")
                  .join("\n");
                const link = buildWhatsAppLink(u.clientPhone, message);
                return (
                  <li key={u.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                    <div className="min-w-0 flex-1">
                      <Link href={`/documents/${u.id}`} className="flex items-center gap-1 font-semibold hover:text-primary">
                        {u.numero} <ArrowUpRight className="size-3.5" />
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {u.clientName || "Client sans nom"} · reste {formatFCFA(u.remaining)}
                        {u.daysLate !== null && u.daysLate > 0 ? ` · ${u.daysLate} j de retard` : ""}
                      </p>
                    </div>
                    {link.ok ? (
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1f8f4e] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1a7a43]"
                      >
                        <MessageCircle className="size-3.5" /> Relancer
                      </a>
                    ) : (
                      <span className="text-xs text-muted-foreground">Numéro invalide</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <p className="text-xs text-muted-foreground">
        Les montants affichés proviennent uniquement des règlements, factures et dépenses enregistrés. Aucune donnée
        estimée n&apos;est ajoutée.
      </p>
    </div>
  );
}
