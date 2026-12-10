"use client";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  Circle,
  Clock,
  FilePlus2,
  FileText,
  HelpCircle,
  ImagePlus,
  LayoutTemplate,
  Palette,
  Receipt,
  Store,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useWorkspace } from "@/lib/workspace/workspace-context";
import { cn } from "@/lib/utils";
import { formatFCFA } from "@/lib/format";

import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/dates";
import { STATUS_LABEL, type DocumentStatus } from "@/lib/documents/status";
import type { DocumentType } from "@/lib/documents/types";

export interface DashboardStats {
  devisTotal: number;
  devisEnvoyes: number;
  devisAcceptes: number;
  facturesTotal: number;
  facturesPayees: number;
  paidAmount: number;
  unpaidAmount: number;
}

export interface RecentDocumentSummary {
  id: string;
  type: DocumentType;
  numero: string;
  status: DocumentStatus;
  clientName: string;
  total: number;
  issueDate: string;
}

export function DashboardView({ stats, recent = [] }: { stats: DashboardStats; recent?: RecentDocumentSummary[] }) {
  const { company, brand } = useWorkspace();
  const steps = [
    { done: !!company.name.trim(), label: "Nom de l'entreprise", href: "/entreprise" },
    { done: !!company.phone.trim(), label: "Numéro de téléphone", href: "/entreprise" },
    { done: !!company.logoUrl, label: "Logo importé", href: "/entreprise" },
    { done: !!brand.analysis, label: "Design à vos couleurs choisi", href: "/entreprise/design" },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <div className="container max-w-6xl space-y-6 py-6 lg:py-10">
      <section
        data-guide="dashboard-hero"
        className="relative overflow-hidden rounded-2xl border border-primary/20 bg-ink p-5 text-white shadow-card sm:p-6"
      >
        <span aria-hidden className="absolute -right-16 -top-20 size-56 rounded-full bg-primary/25 blur-3xl" />
        <span aria-hidden className="absolute -bottom-24 left-1/3 size-56 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="relative flex items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-300 ring-1 ring-white/15">
            <FileText className="size-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">Tableau de bord</p>
            <h1 className="mt-0.5 truncate font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              {company.name ? `Bonjour, ${company.name}` : "Bienvenue sur FACTURE PRO !"}
            </h1>
            <p className="mt-1 text-sm text-white/70">Gérez vos devis, factures et paiements en toute simplicité.</p>
          </div>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-3">
        <QuickAction href="/documents/nouveau?type=devis" icon={FilePlus2} title="Nouveau devis" text="Estimez un travail" primary />
        <QuickAction href="/documents/nouveau?type=facture" icon={Receipt} title="Nouvelle facture" text="Faites-vous payer" />
        <QuickAction href="/entreprise/design" icon={Palette} title="Mes couleurs" text="Design des documents" />
      </div>

      {doneCount < steps.length && (
        <Card className="animate-fade-up">
          <CardHeader>
            <CardTitle>Préparez vos documents</CardTitle>
            <CardDescription>
              {doneCount}/{steps.length} étapes · vos clients verront ces informations sur chaque devis et facture.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-4 h-2 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
            </div>
            <ul className="grid gap-1 sm:grid-cols-2">
              {steps.map((s) => (
                <li key={s.label}>
                  <Link href={s.href} className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-secondary">
                    {s.done ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5 text-muted-foreground/50" />}
                    <span className={cn(s.done && "text-muted-foreground line-through")}>{s.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card className="border-border/70 shadow-card">
        <CardContent className="flex items-center gap-4 p-4 sm:p-5">
          <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-white p-2">
            {company.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={company.logoThumbUrl ?? company.logoUrl} alt={`Logo ${company.name || "entreprise"}`} className="max-h-full max-w-full object-contain" />
            ) : (
              <ImagePlus className="size-7 text-muted-foreground" aria-hidden />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-lg font-bold">{company.name || "Votre entreprise"}</p>
            <p className="mt-1 text-sm text-muted-foreground">Identité visuelle appliquée à vos devis et factures.</p>
            <Link href="/entreprise" className="mt-2 inline-flex text-sm font-semibold text-primary hover:underline">Mon entreprise</Link>
          </div>
          <Link href="/entreprise/design" className="hidden shrink-0 rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-secondary sm:block">Personnaliser</Link>
        </CardContent>
      </Card>

      <section aria-labelledby="stats-title" data-guide="dashboard-stats" className="space-y-3">
        <h2 id="stats-title" className="font-display text-lg font-bold">
          Activité
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Chiffre d'affaires",
              value: formatFCFA(stats.paidAmount + stats.unpaidAmount),
              hint: "Factures et encaissés cumulés",
              icon: Receipt,
              tone: "from-emerald-500 to-teal-600",
            },
            {
              label: "Montant encaissé",
              value: formatFCFA(stats.paidAmount),
              hint: `${stats.facturesPayees} facture${stats.facturesPayees > 1 ? "s" : ""} payée${stats.facturesPayees > 1 ? "s" : ""}`,
              icon: Banknote,
              tone: "from-sky-500 to-blue-600",
            },
            {
              label: "Reste à recevoir",
              value: formatFCFA(stats.unpaidAmount),
              hint: `${Math.max(0, stats.facturesTotal - stats.facturesPayees)} impayée${stats.facturesTotal - stats.facturesPayees > 1 ? "s" : ""}`,
              icon: Clock,
              tone: "from-violet-500 to-indigo-600",
            },
            {
              label: "Factures & devis",
              value: String(stats.facturesTotal + stats.devisTotal),
              hint: `${stats.facturesTotal} facture${stats.facturesTotal > 1 ? "s" : ""} · ${stats.devisTotal} devis`,
              icon: FileText,
              tone: "from-amber-500 to-orange-600",
            },
          ].map((t, index) => {
            const Icon = t.icon;
            return (
              <div
                key={t.label}
                data-guide={index === 0 ? "dashboard-stat-card" : undefined}
                className={cn("relative overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-white shadow-card", t.tone)}
              >
                <Icon className="absolute right-3 top-3 size-5 opacity-30" aria-hidden />
                <p className="text-[11px] font-semibold uppercase tracking-wide text-white/80">{t.label}</p>
                <p className="tabular mt-1.5 truncate font-display text-2xl font-extrabold tracking-tight">{t.value}</p>
                <p className="mt-1 truncate text-xs text-white/75">{t.hint}</p>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/documents" className="group flex items-center gap-3 rounded-xl border bg-card p-4 hover:border-primary/40">
          <FileText className="size-5 text-primary" />
          <span className="flex-1 text-sm font-semibold">Historique des documents</span>
          <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </Link>
        <Link href="/modeles" className="group flex items-center gap-3 rounded-xl border bg-card p-4 hover:border-primary/40">
          <LayoutTemplate className="size-5 text-primary" />
          <span className="flex-1 text-sm font-semibold">Modèles de documents</span>
          <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </Link>
        <Link href="/entreprise" className="group flex items-center gap-3 rounded-xl border bg-card p-4 hover:border-primary/40">
          <Store className="size-5 text-primary" />
          <span className="flex-1 text-sm font-semibold">Mon entreprise</span>
          <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </Link>
        <Link href="/aide" className="group flex items-center gap-3 rounded-xl border bg-card p-4 hover:border-primary/40">
          <HelpCircle className="size-5 text-primary" />
          <span className="flex-1 text-sm font-semibold">Aide &amp; assistant</span>
          <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>

      {recent.length > 0 && (
        <Card className="border-border/70 shadow-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base">Activités récentes</CardTitle>
              <CardDescription>Vos 5 derniers devis et factures.</CardDescription>
            </div>
            <Link href="/documents" className="text-xs font-semibold text-primary hover:underline">
              Tout voir
            </Link>
          </CardHeader>
          <CardContent className="divide-y p-0">
            {recent.map((doc) => (
              <Link
                key={doc.id}
                href={`/documents/${doc.id}`}
                className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-secondary/40"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {doc.numero} · {doc.clientName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {doc.type === "devis" ? "Devis" : "Facture"} · {formatDate(doc.issueDate)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <Badge variant={doc.status === "paye" || doc.status === "accepte" ? "success" : doc.status === "annule" || doc.status === "refuse" ? "destructive" : "neutral"}>
                    {STATUS_LABEL[doc.status] ?? doc.status}
                  </Badge>
                  <span className="tabular font-display font-bold">{formatFCFA(doc.total)}</span>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function QuickAction({
  href,
  icon: Icon,
  title,
  text,
  primary,
}: {
  href: string;
  icon: typeof FilePlus2;
  title: string;
  text: string;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex items-center gap-4 rounded-2xl border p-4 transition-all hover:-translate-y-0.5 hover:shadow-lift active:translate-y-0",
        primary ? "border-primary bg-primary text-primary-foreground" : "bg-card",
      )}
    >
      <span
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-xl",
          primary ? "bg-white/15" : "bg-primary/10 text-primary",
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block font-display font-bold">{title}</span>
        <span className={cn("block text-sm", primary ? "text-primary-foreground/80" : "text-muted-foreground")}>{text}</span>
      </span>
    </Link>
  );
}
