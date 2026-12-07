import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Politique de confidentialité" };

export default function ConfidentialitePage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">FACTURE PRO</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Politique de confidentialité</h1>
      <p className="mt-2 text-sm text-muted-foreground">Dernière mise à jour : 7 décembre 2026.</p>

      <div className="prose prose-sm mt-8 max-w-none text-foreground">
        <h2 className="font-display text-lg font-bold">1. Données collectées</h2>
        <p className="text-muted-foreground">
          Nous collectons les données nécessaires à la création et à l’utilisation de votre compte : nom, adresse e-mail,
          informations de connexion. Selon l’usage, vous pouvez enregistrer des données commerciales (clients, devis,
          factures, dépenses, justificatifs) que vous saisissez dans l’application.
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">2. Finalités</h2>
        <p className="text-muted-foreground">
          Ces données servent à : fournir le service (authentification, stockage de vos documents), sécuriser les accès,
          assurer le support, traiter les abonnements et obligations légales le cas échéant. Nous ne vendons pas vos données
          personnelles.
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">3. Connexion avec Google</h2>
        <p className="text-muted-foreground">
          Si vous choisissez « Continuer avec Google », nous recevons de Google les informations autorisées (notamment votre
          identité et votre adresse e-mail) pour créer ou accéder à votre compte FACTURE PRO, conformément à votre
          consentement lors de l’autorisation Google.
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">4. Stockage et sous-traitants</h2>
        <p className="text-muted-foreground">
          Vos données sont hébergées sur des infrastructures utilisées par FACTURE PRO (notamment base de données et
          stockage de fichiers). L’accès est limité aux traitements nécessaires au service. Les communications sensibles
          (mots de passe) sont traitées par des mécanismes de sécurité standards (hachage) gérés par notre fournisseur
          d’authentification.
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">5. Conservation</h2>
        <p className="text-muted-foreground">
          Nous conservons vos données tant que votre compte est actif ou selon les obligations légales applicables. Vous
          pouvez demander la suppression de votre compte et des données associées via le support, sous réserve des
          obligations de conservation légale (comptabilité, etc.).
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">6. Sécurité</h2>
        <p className="text-muted-foreground">
          Nous mettons en œuvre des mesures raisonnables (contrôle d’accès, sessions sécurisées, vérifications côté serveur)
          pour protéger vos données. Aucun système n’étant infaillible, signalez-nous rapidement tout incident suspect.
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">7. Vos droits</h2>
        <p className="text-muted-foreground">
          Selon votre pays de résidence, vous pouvez disposer de droits d’accès, de rectification ou de suppression de vos
          données. Pour les exercer, contactez le support FACTURE PRO avec les informations nécessaires à votre
          identification.
        </p>

        <h2 className="mt-6 font-display text-lg font-bold">8. Mises à jour</h2>
        <p className="text-muted-foreground">
          Cette politique peut être mise à jour. La date de dernière mise à jour figure en haut de page. En cas de
          changement important, nous pouvons vous en informer dans l’application.
        </p>
      </div>

      <div className="mt-10 flex flex-wrap gap-3 border-t pt-6">
        <Link href="/conditions" className="text-sm font-semibold text-primary hover:underline">
          Conditions d’utilisation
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
