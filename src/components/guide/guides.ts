export type GuideStep = {
  id: string;
  title: string;
  body: string;
  /** data-guide attribute value to highlight */
  target?: string;
  /** If set, guide will try to navigate (client router) before showing */
  href?: string;
};

export type GuideDef = {
  id: string;
  title: string;
  description: string;
  steps: GuideStep[];
};

export const FIRST_GUIDE_ID = "onboarding";

const onboardingSteps: GuideStep[] = [
  {
    id: "welcome",
    title: "Bienvenue dans FACTURE PRO",
    body: "Créez des devis et factures professionnels en FCFA à votre image, suivez vos paiements et partagez sur WhatsApp en quelques secondes.",
    target: "nav-dashboard",
    href: "/tableau-de-bord",
  },
  {
    id: "notifications",
    title: "Notifications en temps réel",
    body: "Recevez vos alertes directement : codes d'activation, paiements, abonnement et sécurité. La cloche indique le nombre de messages non lus.",
    target: "notifications-bell",
    href: "/tableau-de-bord",
  },
  {
    id: "menu",
    title: "Menu accessible",
    body: "Réduisez le menu pour gagner de l'espace. Sur mobile, ouvrez le menu pour retrouver toutes les rubriques.",
    target: "sidebar-toggle",
    href: "/tableau-de-bord",
  },
  {
    id: "company",
    title: "Configuration de l'entreprise",
    body: "Renseignez le nom de votre entreprise, votre téléphone, votre adresse et importez votre logo pour qu'ils apparaissent sur tous vos documents.",
    href: "/entreprise",
  },
  {
    id: "personalization",
    title: "Personnalisation & couleurs",
    body: "FACTURE PRO extrait automatiquement les couleurs de votre logo. Vous pouvez aussi choisir un modèle et ajuster la mise en page.",
    href: "/entreprise/design",
  },
  {
    id: "clients",
    title: "Gestion des clients",
    body: "Ajoutez vos clients, modifiez leurs coordonnées et retrouvez tout l'historique de leurs devis et factures.",
    target: "nav-clients",
    href: "/clients",
  },
  {
    id: "products",
    title: "Produits et prestations",
    body: "Dans vos documents, ajoutez des produits ou prestations avec leur prix unitaire et choisissez parmi les unités métiers ou vos propres unités.",
    target: "create-document-btn",
    href: "/documents/nouveau",
  },
  {
    id: "devis",
    title: "Création d'un devis",
    body: "Sélectionnez un client, ajoutez vos lignes, appliquez une remise si besoin, vérifiez le total automatique et générez votre PDF.",
    target: "create-document-btn",
    href: "/documents/nouveau?type=devis",
  },
  {
    id: "facture",
    title: "Création d'une facture",
    body: "Créez une facture directement ou transformez un devis accepté en facture en un seul clic, sans rien ressaisir.",
    target: "nav-documents",
    href: "/documents",
  },
  {
    id: "share",
    title: "Partage et téléchargement",
    body: "Téléchargez le PDF, imprimez-le ou envoyez-le directement à votre client sur WhatsApp. Tous vos documents restent archivés ici.",
    target: "nav-documents",
    href: "/documents",
  },
  {
    id: "finances",
    title: "Tableau de bord et finances",
    body: "Suivez votre chiffre d'affaires, les factures payées, impayées et les montants restants à recevoir en temps réel.",
    target: "dashboard-stats",
    href: "/tableau-de-bord",
  },
  {
    id: "abonnement",
    title: "Abonnement et assistance",
    body: "Consultez la date d'expiration de votre abonnement (2 000 FCFA/mois), activez un code et accédez à l'aide à tout moment.",
    target: "nav-subscription",
    href: "/abonnement",
  },
];

export const GUIDES: GuideDef[] = [
  {
    id: FIRST_GUIDE_ID,
    title: "Tutoriel complet",
    description: "Parcours guidé : entreprise, logo, clients, devis, facture, WhatsApp, finances et abonnement.",
    steps: onboardingSteps,
  },
  {
    id: "decouverte",
    title: "Découverte rapide",
    description: "Repérer les boutons essentiels du tableau de bord en 2 étapes.",
    steps: [
      { id: "welcome", title: "Tableau de bord", body: "Votre vue d'ensemble pour suivre vos ventes et créer un document.", target: "nav-dashboard", href: "/tableau-de-bord" },
      { id: "create", title: "Nouveau document", body: "Cliquez ici à tout moment pour créer un devis ou une facture.", target: "create-document-btn", href: "/documents/nouveau" },
    ],
  },
];
