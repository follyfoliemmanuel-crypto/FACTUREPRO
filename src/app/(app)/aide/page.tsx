import type { Metadata } from "next";
import Link from "next/link";
import { CreditCard, FileText, LifeBuoy, ShieldCheck, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Aide & assistance" };

const RACCOURCIS = [
  {
    href: "/documents/nouveau",
    icon: FileText,
    title: "Créer un devis ou une facture",
    body: "Renseignez le client, les lignes et le total, puis enregistrez et téléchargez le PDF.",
  },
  {
    href: "/abonnement",
    icon: CreditCard,
    title: "Abonnement et activation",
    body: "Vérifiez votre date d'expiration, payez par Mobile Money ou saisissez un code d'activation.",
  },
  {
    href: "/parametres",
    icon: ShieldCheck,
    title: "Compte et sécurité",
    body: "Modifiez votre mot de passe, activez la double vérification et gérez vos appareils.",
  },
];

export default function AidePage() {
  return (
    <div className="container max-w-[900px] space-y-5 py-5 lg:py-8">
      <PageHeader
        title="Aide & assistance"
        description="Posez votre question à l'assistant IA : il répond avec vos vrais chiffres, ou ouvrez directement la rubrique concernée."
      />

      <Card className="border-primary/30 bg-primary/[0.04]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" /> Assistant IA
          </CardTitle>
          <CardDescription>
            « Combien ai-je encaissé ce mois-ci ? », « Quels clients me doivent de l&apos;argent ? », « Fais-moi un bilan de mes ventes. »
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Les montants sont calculés dans votre base, pour votre entreprise uniquement.
          </p>
          <Button asChild size="sm">
            <Link href="/assistant">
              <Sparkles className="size-4" /> Ouvrir l&apos;assistant
            </Link>
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        {RACCOURCIS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-primary/[0.03]"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <item.icon className="size-4" />
            </span>
            <p className="mt-3 text-sm font-semibold">{item.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.body}</p>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <LifeBuoy className="size-4 text-primary" /> Besoin d&apos;une aide humaine ?
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          <p>
            Si l&apos;assistant ne règle pas votre problème, contactez l&apos;équipe FACTURE PRO depuis la page{" "}
            <Link href="/parametres" className="font-semibold text-foreground underline underline-offset-2">
              Paramètres
            </Link>{" "}
            et précisez votre email de compte, la page concernée et ce qui bloque.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
