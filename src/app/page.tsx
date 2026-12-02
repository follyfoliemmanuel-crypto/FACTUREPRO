import Link from "next/link";
import { ArrowRight, Check, FileText, MessageCircle, Palette, Smartphone } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SUBSCRIPTION_PRICE_LABEL } from "@/lib/subscription";

const FEATURES = [
  { icon: FileText, title: "Devis et factures en 30 secondes", text: "Ajoutez vos lignes, le total en FCFA se calcule tout seul." },
  { icon: MessageCircle, title: "Envoi sur WhatsApp", text: "Message prêt pour votre client, PDF à joindre en un geste." },
  { icon: Palette, title: "Vos couleurs, automatiquement", text: "Importez votre logo : trois designs à vos couleurs vous sont proposés." },
  { icon: Smartphone, title: "Pensé pour le téléphone", text: "Rapide, lisible et simple, même avec une connexion limitée." },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-background">
      <header className="container flex h-16 items-center justify-between">
        <BrandMark />
        <div className="flex gap-2">
          <Link href="/connexion" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
            Se connecter
          </Link>
          <Link href="/inscription" className={cn(buttonVariants({ size: "sm" }))}>
            Créer un compte
          </Link>
        </div>
      </header>

      <section className="container grid gap-10 pb-16 pt-8 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:pt-16">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full bg-accent/20 px-3 py-1 text-xs font-bold text-[hsl(30_70%_25%)]">
            Fait pour Lomé et tout le Togo
          </span>
          <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            Vos devis et factures <span className="text-primary">pros</span>, envoyés sur WhatsApp.
          </h1>
          <p className="mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">
            Menuisiers, électriciens, coiffeuses, couturiers, boutiques : créez un document propre à votre nom, en
            FCFA, et transmettez-le à votre client en quelques secondes.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/inscription" className={cn(buttonVariants({ size: "lg" }))}>
              Créer mon compte <ArrowRight />
            </Link>
            <Link href="/connexion" className={cn(buttonVariants({ size: "lg", variant: "outline" }))}>
              J&apos;ai déjà un compte
            </Link>
          </div>
        </div>

        {/* Illustration : un document stylisé (pas une capture factice) */}
        <div className="relative mx-auto w-full max-w-md" aria-hidden>
          <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-grain" />
          <div className="rotate-[-2deg] rounded-2xl border bg-card p-6 shadow-lift">
            <div className="flex items-center justify-between">
              <div className="size-10 rounded-lg bg-primary" />
              <div className="text-right">
                <div className="font-display text-xl font-extrabold tracking-widest text-primary">FACTURE</div>
                <div className="mt-1 h-2 w-20 rounded bg-secondary" />
              </div>
            </div>
            <div className="mt-6 h-7 rounded-md bg-primary" />
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex justify-between border-b py-3">
                <div className="h-2.5 w-32 rounded bg-secondary" />
                <div className="h-2.5 w-14 rounded bg-secondary" />
              </div>
            ))}
            <div className="ml-auto mt-5 w-44 rounded-lg bg-primary px-4 py-3 text-right text-primary-foreground">
              <div className="text-[10px] font-semibold uppercase opacity-80">Total</div>
              <div className="font-display text-lg font-extrabold">125 000 FCFA</div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y bg-card/60">
        <div className="container grid gap-6 py-12 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title}>
              <f.icon className="size-6 text-primary" />
              <h2 className="mt-3 font-display font-bold">{f.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container py-16">
        <div className="mx-auto max-w-md rounded-2xl border bg-card p-6 text-center shadow-card">
          <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Un seul abonnement</p>
          <p className="mt-2 font-display text-4xl font-extrabold">{SUBSCRIPTION_PRICE_LABEL}</p>
          <p className="mt-1 text-sm text-muted-foreground">par mois · toutes les fonctionnalités incluses</p>
          <ul className="mt-5 space-y-2 text-left text-sm">
            {["Devis et factures illimités", "Clients et historique", "PDF et partage WhatsApp", "Design automatique à vos couleurs"].map(
              (t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="size-4 text-success" /> {t}
                </li>
              ),
            )}
          </ul>
          <p className="mt-5 text-xs text-muted-foreground">Paiement par Flooz ou TMoney, activation par code.</p>
        </div>
      </section>

      <footer className="container border-t py-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} FACTURE PRO · Lomé, Togo
      </footer>
    </div>
  );
}
