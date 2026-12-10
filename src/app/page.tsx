import Link from "next/link";
import {
  ArrowRight,
  Check,
  CreditCard,
  FileText,
  HelpCircle,
  MessageCircle,
  Palette,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { IntroSplash } from "@/components/landing/intro-splash";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SUBSCRIPTION_PRICE_LABEL } from "@/lib/subscription";
import { redirect } from "next/navigation";
import { signedInDestination } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    icon: FileText,
    title: "Devis en 30 secondes",
    text: "Ajoutez vos articles, quantités et unités métiers. Les totaux en FCFA et le montant en lettres se calculent seuls.",
  },
  {
    icon: Receipt,
    title: "Factures & reçus PDF",
    text: "Transformez un devis accepté en facture en un clic, enregistrez les acomptes et éditez des reçus propres.",
  },
  {
    icon: Palette,
    title: "Couleurs de votre logo",
    text: "Importez votre logo : FACTURE PRO extrait vos couleurs dominantes et propose des modèles adaptés.",
  },
  {
    icon: MessageCircle,
    title: "Partage direct WhatsApp",
    text: "Message client déjà rédigé avec le récapitulatif et le PDF prêt à être envoyé sur WhatsApp.",
  },
  {
    icon: Users,
    title: "Répertoire clients",
    text: "Retrouvez les coordonnées de vos clients et l'historique complet de leurs devis et factures.",
  },
  {
    icon: Smartphone,
    title: "Pensé pour Android",
    text: "Interface légère et fluide même avec une connexion mobile modeste, sans connaissance comptable requise.",
  },
];

const STEPS = [
  {
    num: "01",
    title: "Configurez votre entreprise",
    text: "Renseignez votre nom, votre téléphone et importez votre logo : vos documents prennent aussitôt vos couleurs.",
  },
  {
    num: "02",
    title: "Créez votre devis ou facture",
    text: "Choisissez un client, ajoutez vos prestations, quantités et remises. Vérifiez l'aperçu PDF en direct.",
  },
  {
    num: "03",
    title: "Téléchargez et envoyez sur WhatsApp",
    text: "Téléchargez votre document A4 propre et partagez-le à votre client en un geste.",
  },
];

const LANDING_MODELS = [
  {
    id: "boutique",
    name: "Boutique",
    tag: "Commerces & livraisons",
    total: "250 000 FCFA",
    lines: [
      ["Pose portail métallique", "185 000"],
      ["Peinture antirouille", "35 000"],
      ["Main-d'œuvre & livraison", "30 000"],
    ],
  },
  {
    id: "chantier",
    name: "Chantier",
    tag: "BTP & construction",
    total: "1 280 000 FCFA",
    lines: [
      ["Lot 1 · Terrassement", "420 000"],
      ["Lot 2 · Réseaux & béton", "610 000"],
      ["Lot 3 · Finitions", "250 000"],
    ],
  },
  {
    id: "signature",
    name: "Signature",
    tag: "Conseil & création",
    total: "320 000 FCFA",
    lines: [
      ["Stratégie de marque", "120 000"],
      ["Direction artistique", "140 000"],
      ["Déclinaisons & livrables", "60 000"],
    ],
  },
] as const;

function LandingModelPreview({ model }: { model: (typeof LANDING_MODELS)[number] }) {
  if (model.id === "chantier") {
    return (
      <div className="rounded-2xl border-2 border-foreground/80 bg-card p-3 shadow-card">
        <div className="flex items-start justify-between gap-2 border-b-2 border-foreground/80 pb-2">
          <div className="flex size-8 items-center justify-center rounded-sm bg-foreground text-[9px] font-extrabold text-background">
            BT
          </div>
          <div className="border-2 border-foreground/80 px-2 py-1 text-right">
            <p className="text-[9px] font-bold uppercase tracking-wider">Devis chantier</p>
            <p className="text-[8px] text-muted-foreground">DEV-089</p>
          </div>
        </div>
        <div className="mt-2 overflow-hidden rounded-sm border border-foreground/60 text-[9px]">
          <div className="grid grid-cols-[1fr_auto] bg-foreground/5 px-2 py-1 font-semibold">
            <span>Désignation</span>
            <span>Montant</span>
          </div>
          {model.lines.map(([label, amount], i) => (
            <div key={label} className={cn("grid grid-cols-[1fr_auto] px-2 py-1.5", i > 0 && "border-t border-foreground/30")}>
              <span>{label}</span>
              <span className="tabular">{amount}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between bg-foreground px-2 py-1.5 text-background">
          <span className="text-[8px] font-semibold uppercase tracking-wider">Total</span>
          <span className="tabular text-[11px] font-extrabold">{model.total}</span>
        </div>
      </div>
    );
  }

  if (model.id === "signature") {
    return (
      <div className="rounded-2xl border bg-card p-5 shadow-card">
        <div className="text-center">
          <p className="font-serif text-lg tracking-[0.22em] text-foreground">SIGNATURE</p>
          <p className="mt-1 text-[8px] uppercase tracking-[0.3em] text-muted-foreground">Conseil & création</p>
        </div>
        <div className="my-3 h-px bg-border" />
        <div className="flex items-baseline justify-between text-[8px] uppercase tracking-[0.18em] text-muted-foreground">
          <span>Facture</span>
          <span>FAC-041</span>
        </div>
        <div className="mt-3 space-y-2">
          {model.lines.map(([label, amount]) => (
            <div key={label} className="flex items-baseline justify-between gap-2 border-b border-border/60 pb-1.5 text-[9px]">
              <span>{label}</span>
              <span className="tabular">{amount}</span>
            </div>
          ))}
        </div>
        <div className="ml-auto mt-3 w-3/5 border-t border-foreground/70 pt-2 text-[9px]">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Total</span>
            <span className="tabular font-display text-sm font-extrabold">{model.total}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border bg-card p-5 shadow-card">
      <div className="flex flex-col items-center border-b border-border/60 pb-3 text-center">
        <div className="flex size-9 items-center justify-center rounded-full bg-primary text-[10px] font-extrabold text-primary-foreground">
          AT
        </div>
        <p className="mt-2 font-display text-xs font-bold">Atelier Togo</p>
        <p className="text-[8px] text-muted-foreground">Lomé · +228 90 12 34 56</p>
      </div>
      <div className="mt-3 flex items-baseline justify-between">
        <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-primary">Facture</span>
        <span className="text-[8px] text-muted-foreground">FAC-024</span>
      </div>
      <div className="mt-2 space-y-1">
        {model.lines.map(([label, amount], i) => (
          <div key={label} className={cn("flex items-baseline justify-between gap-2 rounded px-2 py-1.5 text-[9px]", i % 2 === 1 && "bg-secondary/60")}>
            <span>{label}</span>
            <span className="tabular">{amount}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-end">
        <div className="rounded-lg bg-primary px-3 py-1.5 text-right text-primary-foreground">
          <p className="text-[7px] font-semibold uppercase tracking-wider opacity-80">Total</p>
          <p className="tabular text-[11px] font-extrabold">{model.total}</p>
        </div>
      </div>
    </div>
  );
}

const FAQS = [
  {
    q: "Dois-je savoir utiliser un logiciel de comptabilité ?",
    a: "Non. FACTURE PRO est conçu pour les artisans, commerçants et prestataires : vous remplissez vos lignes et le logiciel calcule tout automatiquement.",
  },
  {
    q: "Mon logo apparaît-il vraiment sur les PDF ?",
    a: "Oui. Votre logo est stocké de façon sécurisée et intégré dans vos devis, factures et reçus de paiement, avec des couleurs assorties.",
  },
  {
    q: "Comment fonctionne l'abonnement à 2 000 FCFA / mois ?",
    a: "Une seule formule simple à 2 000 FCFA par mois, tout inclus. Vous payez par Flooz ou TMoney ou utilisez un code d'activation remis par l'administration.",
  },
  {
    q: "Puis-je l'utiliser sur mon téléphone Android ?",
    a: "Oui. Toute l'application est optimisée pour les écrans de téléphone Android, tablettes et ordinateurs.",
  },
  {
    q: "Mes données sont-elles protégées ?",
    a: "Oui. Chaque entreprise est strictement isolée, les connexions sont chiffrées et vos documents restent accessibles à tout moment.",
  },
];

export default async function LandingPage({
  searchParams,
}: {
  searchParams?: Promise<{ vitrine?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const destination = await signedInDestination();
  if (destination && params.vitrine !== "1") redirect(destination);

  return (
    <div className="min-h-dvh bg-[radial-gradient(ellipse_85%_55%_at_50%_-15%,hsl(var(--primary)/0.09),transparent)] bg-background">
      <IntroSplash />

      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/90 backdrop-blur">
        <div className="container flex h-16 items-center justify-between gap-4">
          <BrandMark />
          <nav className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex" aria-label="Navigation publique">
            <a href="#fonctionnalites" className="hover:text-foreground">Fonctionnalités</a>
            <a href="#exemples" className="hover:text-foreground">Modèles</a>
            <a href="#tarif" className="hover:text-foreground">Tarif</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            {destination ? (
              <Link href={destination} className={cn(buttonVariants({ size: "sm" }))}>
                Mon espace <ArrowRight />
              </Link>
            ) : (
              <>
                <Link href="/connexion" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
                  Se connecter
                </Link>
                <Link href="/inscription" className={cn(buttonVariants({ size: "sm" }))}>
                  Créer un compte
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 1. HERO */}
      <section className="container grid gap-12 pb-16 pt-10 lg:grid-cols-[1.08fr_1fr] lg:items-center lg:pb-24 lg:pt-16">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/[0.06] px-3 py-1 text-xs font-semibold text-primary">
            <Sparkles className="size-3.5" /> Conçu pour les professionnels au Togo
          </span>
          <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-[54px]">
            Des devis et factures <span className="text-primary">professionnels</span>, envoyés sur WhatsApp.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Artisans, boutiques et prestataires : créez des documents en FCFA à l&apos;image de votre entreprise,
            suivez vos paiements et encaissez plus vite sans logiciel compliqué.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href={destination ?? "/inscription"} className={cn(buttonVariants({ size: "lg" }))}>
              {destination ? "Accéder à mon espace" : "Créer mon compte"} <ArrowRight />
            </Link>
            <a href="#exemples" className={cn(buttonVariants({ size: "lg", variant: "outline" }))}>
              Voir les modèles PDF
            </a>
          </div>
          <div className="mt-8 grid max-w-lg grid-cols-3 gap-4 border-t border-border/60 pt-6">
            <div>
              <p className="font-display text-xl font-extrabold text-foreground sm:text-2xl">{SUBSCRIPTION_PRICE_LABEL}</p>
              <p className="text-xs text-muted-foreground">Par mois, tout inclus</p>
            </div>
            <div>
              <p className="font-display text-xl font-extrabold text-foreground sm:text-2xl">30 sec</p>
              <p className="text-xs text-muted-foreground">Pour créer un devis</p>
            </div>
            <div>
              <p className="font-display text-xl font-extrabold text-foreground sm:text-2xl">100 %</p>
              <p className="text-xs text-muted-foreground">Flooz, TMoney &amp; WhatsApp</p>
            </div>
          </div>
        </div>

        {/* Aperçu visuel original FACTURE PRO */}
        <div className="relative mx-auto w-full max-w-lg lg:max-w-none" aria-hidden>
          <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-primary/12 via-transparent to-accent/10 blur-2xl" />
          <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-lift sm:p-7">
            <div className="flex items-center justify-between border-b border-border/60 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex size-11 items-center justify-center rounded-xl bg-primary text-sm font-extrabold text-primary-foreground">
                  AT
                </div>
                <div>
                  <p className="font-display text-sm font-bold">Atelier Togo Design</p>
                  <p className="text-[11px] text-muted-foreground">Lomé · +228 90 12 34 56</p>
                </div>
              </div>
              <div className="text-right">
                <div className="font-display text-base font-extrabold tracking-[0.18em] text-primary">FACTURE</div>
                <div className="text-[11px] text-muted-foreground">N° FAC-024</div>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-xs">
              <div className="grid grid-cols-[1fr_auto_auto] gap-3 rounded-md bg-secondary/60 px-3 py-1.5 font-semibold text-muted-foreground">
                <span>Désignation</span>
                <span>Qté</span>
                <span>Montant</span>
              </div>
              {[
                { name: "Pose portail métallique", qty: "1 lot", price: "185 000 FCFA" },
                { name: "Peinture antirouille & finition", qty: "2 pots", price: "35 000 FCFA" },
                { name: "Main-d'œuvre & livraison", qty: "1 forfait", price: "30 000 FCFA" },
              ].map((line) => (
                <div key={line.name} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 rounded-lg border border-border/50 px-3 py-2">
                  <span className="truncate font-medium">{line.name}</span>
                  <span className="text-muted-foreground">{line.qty}</span>
                  <span className="tabular font-semibold">{line.price}</span>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">
                <Check className="size-3.5" /> Payée · Flooz
              </div>
              <div className="rounded-xl bg-primary px-4 py-2.5 text-right text-primary-foreground shadow-soft">
                <div className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Total TTC</div>
                <div className="tabular font-display text-lg font-extrabold">250 000 FCFA</div>
              </div>
            </div>
          </div>
          <div className="absolute -bottom-5 -left-3 z-10 hidden w-48 rounded-xl border border-border/70 bg-card p-3 shadow-lift sm:block">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Encaissé ce mois</p>
            <p className="tabular mt-1 font-display text-lg font-extrabold">1 240 000 FCFA</p>
            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-success">
              <TrendingUp className="size-3" /> +18 % vs mois dernier
            </p>
          </div>
        </div>
      </section>

      {/* 2. FONCTIONNALITÉS */}
      <section id="fonctionnalites" className="border-y border-border/60 bg-card/50 py-16">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              Tout ce qu&apos;il faut pour gérer vos ventes simplement
            </h2>
            <p className="mt-3 text-sm text-muted-foreground sm:text-base">
              Une interface claire pour créer vos documents, personnaliser votre image et suivre vos encaissements.
            </p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-xl border border-border/60 bg-background p-6 shadow-card">
                <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <f.icon className="size-5" />
                </span>
                <h3 className="mt-4 font-display text-base font-bold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. DÉMONSTRATION VISUELLE DES MODÈLES */}
      <section id="exemples" className="container py-16">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            Des modèles adaptés à chaque métier
          </h2>
          <p className="mt-3 text-sm text-muted-foreground sm:text-base">
            BTP, boutique, prestataire, informatique ou artisan : choisissez votre style et laissez votre logo colorer vos documents.
          </p>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {LANDING_MODELS.map((model) => (
            <div key={model.id}>
              <LandingModelPreview model={model} />
              <div className="mt-3 flex items-baseline justify-between gap-2 px-1">
                <div>
                  <p className="font-display text-sm font-bold">{model.name}</p>
                  <p className="text-xs text-muted-foreground">{model.tag}</p>
                </div>
                <span className="text-[11px] font-semibold text-primary">Aperçu réel</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. SIMPLICITÉ EN 3 ÉTAPES */}
      <section className="border-y border-border/60 bg-card/50 py-16">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              Prêt en 3 étapes simples
            </h2>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.num} className="rounded-xl border bg-background p-6">
                <span className="font-display text-2xl font-extrabold text-primary">{s.num}</span>
                <h3 className="mt-3 font-display text-base font-bold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. TARIFICATION */}
      <section id="tarif" className="container py-16 sm:py-20">
        <div className="mx-auto max-w-lg rounded-2xl border border-primary/25 bg-card p-8 text-center shadow-lift">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <CreditCard className="size-3.5" /> Formule unique sans surprise
          </span>
          <p className="mt-4 font-display text-5xl font-extrabold tracking-tight">{SUBSCRIPTION_PRICE_LABEL}</p>
          <p className="mt-1 text-sm text-muted-foreground">par mois · toutes les fonctionnalités incluses</p>
          <ul className="mt-6 space-y-3 text-left text-sm">
            {[
              "Devis, factures et reçus PDF illimités",
              "Bibliothèque complète de modèles de documents",
              "Couleurs automatiques à partir de votre logo",
              "Partage WhatsApp en un clic & suivi des paiements",
              "Assistant IA intégré pour répondre sur vos vrais chiffres",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-success" /> <span>{t}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs text-muted-foreground">Paiement simple par Flooz, TMoney ou code d&apos;activation.</p>
          <Link href={destination ?? "/inscription"} className={cn(buttonVariants({ size: "lg", className: "mt-6 w-full" }))}>
            Commencer maintenant
          </Link>
        </div>
      </section>

      {/* 6. FAQ */}
      <section id="faq" className="border-t border-border/60 bg-card/40 py-16">
        <div className="container max-w-3xl">
          <div className="text-center">
            <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Questions fréquentes</h2>
          </div>
          <div className="mt-8 space-y-3">
            {FAQS.map((item) => (
              <div key={item.q} className="rounded-xl border bg-background p-5">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold sm:text-base">
                  <HelpCircle className="size-4 shrink-0 text-primary" /> {item.q}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. CTA FINAL */}
      <section className="container py-14 text-center">
        <div className="mx-auto max-w-2xl rounded-2xl bg-primary px-6 py-10 text-primary-foreground shadow-lift sm:px-10">
          <ShieldCheck className="mx-auto size-8 opacity-90" />
          <h2 className="mt-3 font-display text-2xl font-extrabold sm:text-3xl">
            Passez à une facturation professionnelle dès aujourd&apos;hui
          </h2>
          <p className="mt-2 text-sm opacity-90 sm:text-base">
            Créez votre compte en moins d&apos;une minute et envoyez votre premier devis sur WhatsApp.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href={destination ?? "/inscription"} className={cn(buttonVariants({ size: "lg", variant: "secondary" }))}>
              Créer mon compte <ArrowRight />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border/60 py-8">
        <div className="container flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
          <span>FACTURE PRO · Devis et factures au Togo</span>
          <div className="flex gap-4">
            <Link href="/conditions" className="hover:text-foreground">Conditions</Link>
            <Link href="/confidentialite" className="hover:text-foreground">Confidentialité</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
