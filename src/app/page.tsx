import Link from "next/link";
import { ArrowRight, Check, FileText, MessageCircle, Palette, Smartphone } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SUBSCRIPTION_PRICE_LABEL } from "@/lib/subscription";
import { redirect } from "next/navigation";
import { signedInDestination } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const FEATURES = [
  { icon: FileText, title: "Devis et factures en 30 secondes", text: "Ajoutez vos lignes, le total en FCFA se calcule tout seul." },
  { icon: MessageCircle, title: "Envoi sur WhatsApp", text: "Message prêt pour votre client, PDF à joindre en un geste." },
  { icon: Palette, title: "Vos couleurs, automatiquement", text: "Importez votre logo : trois designs à vos couleurs vous sont proposés." },
  { icon: Smartphone, title: "Pensé pour le téléphone", text: "Rapide, lisible et simple, même avec une connexion limitée." },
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
    <div className="min-h-dvh bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,hsl(var(--primary)/0.08),transparent)] bg-background">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/90 backdrop-blur">
        <div className="container flex h-16 items-center justify-between">
          <BrandMark />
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

      <section className="container grid gap-12 pb-20 pt-12 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:pt-20">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/[0.06] px-3 py-1 text-xs font-semibold text-primary">
            Conçu pour le Togo
          </span>
          <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            Des devis et factures <span className="text-primary">professionnels</span>, envoyés sur WhatsApp.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Artisans, commerçants, prestataires : créez des documents à votre nom en FCFA, avec votre logo et vos couleurs,
            puis partagez-les en quelques secondes.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/inscription" className={cn(buttonVariants({ size: "lg" }))}>
              Créer mon compte <ArrowRight />
            </Link>
            <Link href="/connexion" className={cn(buttonVariants({ size: "lg", variant: "outline" }))}>
              J&apos;ai déjà un compte
            </Link>
          </div>
          <p className="mt-6 text-xs text-muted-foreground">
            Activation simple · Paiement Flooz ou TMoney · Données hébergées de façon sécurisée
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-md lg:max-w-none" aria-hidden>
          <div className="absolute -inset-8 -z-10 rounded-[2.5rem] bg-gradient-to-br from-primary/10 via-transparent to-primary/5 blur-2xl" />
          <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-lift sm:p-8">
            <div className="flex items-center justify-between border-b border-border/60 pb-5">
              <div className="space-y-2">
                <div className="h-10 w-10 rounded-xl bg-primary/90" />
                <div className="h-2 w-24 rounded bg-secondary" />
              </div>
              <div className="text-right">
                <div className="font-display text-lg font-bold tracking-[0.2em] text-primary">FACTURE</div>
                <div className="mt-1 text-xs text-muted-foreground">N° FAC-001</div>
              </div>
            </div>
            <div className="mt-5 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center justify-between rounded-lg bg-secondary/40 px-3 py-2.5">
                  <div className="h-2.5 w-28 rounded bg-foreground/10 sm:w-40" />
                  <div className="h-2.5 w-16 rounded bg-foreground/10" />
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-end">
              <div className="rounded-xl bg-primary px-5 py-3 text-right text-primary-foreground shadow-soft">
                <div className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Total à payer</div>
                <div className="font-display text-xl font-extrabold">125 000 FCFA</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-border/60 bg-card/50">
        <div className="container grid gap-6 py-14 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-xl border border-border/50 bg-background/60 p-5">
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <f.icon className="size-5" />
              </span>
              <h2 className="mt-4 font-display text-base font-bold">{f.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container py-16 sm:py-20">
        <div className="mx-auto max-w-md rounded-2xl border border-border/70 bg-card p-8 text-center shadow-card">
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground">Abonnement unique</p>
          <p className="mt-3 font-display text-5xl font-extrabold tracking-tight">{SUBSCRIPTION_PRICE_LABEL}</p>
          <p className="mt-1 text-sm text-muted-foreground">par mois · toutes les fonctionnalités</p>
          <ul className="mt-6 space-y-3 text-left text-sm">
            {["Devis et factures illimités", "Clients et historique", "PDF et envoi WhatsApp", "Design aux couleurs de votre logo"].map(
              (t) => (
                <li key={t} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" /> <span>{t}</span>
                </li>
              ),
            )}
          </ul>
          <p className="mt-6 text-xs text-muted-foreground">Activation par code après paiement Flooz ou TMoney.</p>
          <Link href="/inscription" className={cn(buttonVariants({ size: "lg", className: "mt-6 w-full" }))}>
            Commencer maintenant
          </Link>
        </div>
      </section>

      <footer className="border-t border-border/60 py-8">
        <div className="container flex flex-col items-center justify-between gap-3 text-center text-xs text-muted-foreground sm:flex-row sm:text-left">
          <p>© {new Date().getFullYear()} FACTURE PRO · Lomé, Togo</p>
          <div className="flex gap-4">
            <Link href="/conditions" className="hover:text-foreground">Conditions</Link>
            <Link href="/confidentialite" className="hover:text-foreground">Confidentialité</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
