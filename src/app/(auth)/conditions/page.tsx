import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Conditions d’utilisation" };

export default function ConditionsPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">FACTURE PRO</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Conditions d’utilisation</h1>
      <p className="mt-2 text-sm text-muted-foreground">Dernière mise à jour : 7 décembre 2026.</p>

      <div className="prose prose-sm mt-8 max-w-none text-foreground">
        <h2 className="font-display text-lg font-bold">1. Objet</h2>
        <p className="text-muted-foreground">
          FACTURE PRO est un service en ligne de création et de gestion de devis, de factures et d’outils commerciaux pour
          artisans, commerçants et petites entreprises. En créant un compte ou en utilisant le service, vous acceptez les
          présentes conditions.
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">2. Compte utilisateur</h2>
        <p className="text-muted-foreground">
          Vous êtes responsable de la confidentialité de vos identifiants et de l’activité réalisée depuis votre compte. Vous
          devez fournir des informations exactes et les maintenir à jour. FACTURE PRO peut suspendre un compte en cas
          d’usage frauduleux ou de non-respect des conditions.
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">3. Utilisation du service</h2>
        <p className="text-muted-foreground">
          Vous vous engagez à utiliser FACTURE PRO de manière licite et à ne pas porter atteinte à des tiers. Les montants,
          totaux et documents que vous émettez relèvent de votre responsabilité. Le service peut évoluer (fonctionnalités,
          limites) avec information raisonnable lorsque c’est possible.
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">4. Abonnement et paiement</h2>
        <p className="text-muted-foreground">
          Certaines fonctionnalités peuvent être accessibles sous abonnement, selon les offres en vigueur affichées dans
          l’application. Les modalités de paiement (notamment Mobile Money) sont précisées lors de la souscription. Sauf
          mention contraire, les frais payés ne sont pas remboursables après activation effective du service, conformément à
          la réglementation applicable.
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">5. Données et contenu</h2>
        <p className="text-muted-foreground">
          Vous conservez la propriété de vos données commerciales (clients, documents, etc.). Vous nous accordez les
          autorisations techniques nécessaires pour héberger et traiter ces données afin de fournir le service (notamment
          stockage sécurisé et génération de documents).
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">6. Disponibilité et responsabilité</h2>
        <p className="text-muted-foreground">
          Nous mettons en œuvre des moyens raisonnables pour assurer la disponibilité du service, sans garantie
          d’absence d’interruption. FACTURE PRO ne saurait être tenu responsable des dommages indirects, pertes de chiffre
          d’affaires ou conséquences liées à une mauvaise utilisation, à une perte de données due à un équipement défaillant
          ou à un manquement de votre part à sauvegarder vos informations importantes.
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">7. Résiliation</h2>
        <p className="text-muted-foreground">
          Vous pouvez cesser d’utiliser le service à tout moment. Nous pouvons suspendre ou fermer un compte en cas de
          violation grave des présentes conditions, après tentative de régularisation lorsque c’est raisonnable.
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">8. Contact</h2>
        <p className="text-muted-foreground">
          Pour toute question relative à ces conditions, contactez le support indiqué dans l’application ou sur les canaux
          officiels de FACTURE PRO.
        </p>
      </div>

      <div className="mt-10 flex flex-wrap gap-3 border-t pt-6">
        <Link href="/confidentialite" className="text-sm font-semibold text-primary hover:underline">
          Politique de confidentialité
        </Link>
        <Link href="/connexion" className="text-sm font-semibold text-primary hover:underline">
          Se connecter
        </Link>
        <Link href="/inscription" className="text-sm font-semibold text-primary hover:underline">
          Créer un compte
        </Link>
      </div>
    </main>
  );
}
