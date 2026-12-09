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
  { id: "welcome", title: "Bienvenue dans FACTURE PRO", body: "Un parcours court pour créer votre premier document. Vous pouvez ignorer ou reprendre plus tard.", target: "nav-dashboard", href: "/tableau-de-bord" },
  { id: "dashboard", title: "Présentation du tableau de bord", body: "Suivez vos factures, devis, paiements et actions rapides.", target: "nav-dashboard", href: "/tableau-de-bord" },
  { id: "company", title: "Configuration de votre entreprise", body: "Renseignez nom, téléphone, coordonnées. Ces infos apparaissent sur vos documents.", href: "/entreprise" },
  { id: "logo", title: "Logo et couleurs automatiques", body: "Ajoutez votre logo : trois designs à vos couleurs vous sont proposés automatiquement.", href: "/entreprise/design" },
  { id: "layout", title: "Personnalisation de la mise en page", body: "Ajustez la position du logo, des blocs, les colonnes, les espacements et les mentions commerciales avec aperçu en direct.", href: "/entreprise/personnalisation" },
  { id: "client", title: "Création d'un client", body: "Ajoutez un client (nom + téléphone). Vous pourrez le réutiliser.", href: "/clients" },
  { id: "products", title: "Produits et prestations", body: "Ajoutez vos lignes (produits/prestations), quantités et prix dans un document.", target: "create-document-btn", href: "/documents/nouveau" },
  { id: "devis", title: "Création d'un devis", body: "Créez un devis, vérifiez les totaux, puis téléchargez le PDF.", target: "create-document-btn", href: "/documents/nouveau" },
  { id: "facture", title: "Transformation d'un devis en facture", body: "Ouvrez un devis puis utilisez « Transformer en facture » pour créer une facture.", href: "/documents" },
  { id: "pdf", title: "Génération et téléchargement du PDF", body: "Depuis un document, téléchargez le PDF (et contrôlez l'aperçu).", href: "/documents" },
  { id: "whatsapp", title: "Partage d'un document par WhatsApp", body: "Envoyez le document à votre client sur WhatsApp (PDF à joindre si besoin).", href: "/documents" },
  { id: "abonnement", title: "Activation et renouvellement", body: "Payez par Flooz ou TMoney ou saisissez un code d'activation pour activer ou prolonger votre abonnement (2 000 FCFA / mois).", href: "/abonnement" },
];

export const GUIDES: GuideDef[] = [
  {
    id: FIRST_GUIDE_ID,
    title: "Guide complet de démarrage",
    description: "Entreprise, logo, mise en page, clients, devis, facture, PDF, WhatsApp et abonnement.",
    steps: onboardingSteps,
  },
  {
    id: "decouverte",
    title: "Découverte du tableau de bord",
    description: "Apprendre à repérer les informations essentielles.",
    steps: [
      { id: "welcome", title: "Bienvenue sur FACTURE PRO", body: "Repérage rapide. Vous pouvez passer à tout moment.", target: "nav-dashboard", href: "/tableau-de-bord" },
      { id: "create", title: "Créer un document", body: "Créez un devis ou une facture.", target: "create-document-btn", href: "/documents/nouveau" },
    ],
  },
];
