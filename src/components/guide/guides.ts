export type GuidePhase = {
  id: string;
  title?: string;
  body?: string;
  /** Attribut data-guide exact de la cible principale. */
  target?: string;
  /** Cibles de secours si l'élément principal n'existe pas / n'est pas disponible. */
  targetFallbacks?: string[];
  /** Rubrique à ouvrir avant d'afficher cette phase. */
  href?: string;
};

export type GuideStep = {
  id: string;
  title: string;
  body: string;
  /** data-guide attribute value to highlight */
  target?: string;
  /** If set, guide will try to navigate (client router) before showing */
  href?: string;
  /** Phases successives dans une même étape : menu, page, action, champ… */
  phases?: GuidePhase[];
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
    phases: [
      { id: "menu", title: "Votre tableau de bord", body: "Ouvrez le tableau de bord pour retrouver vos indicateurs.", target: "nav-dashboard" },
      {
        id: "page",
        title: "Votre espace FACTURE PRO",
        body: "C'est ici que vous retrouvez les actions rapides, les indicateurs et votre activité.",
        target: "dashboard-hero",
        targetFallbacks: ["dashboard-stats"],
        href: "/tableau-de-bord",
      },
    ],
  },
  {
    id: "notifications",
    title: "Notifications en temps réel",
    body: "Recevez vos alertes directement : codes d'activation, paiements, abonnement et sécurité. La cloche indique le nombre de messages non lus.",
    phases: [
      {
        id: "bell",
        title: "Votre cloche de notifications",
        body: "La pastille indique le nombre de notifications non lues.",
        target: "notifications-bell",
        href: "/tableau-de-bord",
      },
      {
        id: "panel",
        title: "Votre panneau de notifications",
        body: "Lisez le message complet, ouvrez le détail, marquez comme lu, puis accédez à toutes les notifications.",
        target: "notifications-panel",
        targetFallbacks: ["notifications-bell"],
      },
    ],
  },
  {
    id: "menu",
    title: "Menu accessible",
    body: "Réduisez le menu pour gagner de l'espace. Sur mobile, ouvrez le menu pour retrouver toutes les rubriques.",
    phases: [
      {
        id: "toggle",
        title: "Menu accessible",
        body: "Réduisez ou déployez le menu sur ordinateur ; ouvrez le tiroir sur mobile pour choisir une rubrique.",
        target: "sidebar-toggle",
        targetFallbacks: ["nav-dashboard"],
        href: "/tableau-de-bord",
      },
    ],
  },
  {
    id: "company",
    title: "Configuration de l'entreprise",
    body: "Renseignez le nom de votre entreprise, votre téléphone, votre adresse et importez votre logo pour qu'ils apparaissent sur tous vos documents.",
    phases: [
      { id: "menu", title: "Ouvrir Mon entreprise", body: "Retrouvez les informations affichées sur vos documents.", target: "nav-company" },
      {
        id: "form",
        title: "Vos informations d'entreprise",
        body: "Renseignez le nom, le téléphone, l'adresse, la ville, puis enregistrez.",
        target: "company-form",
        targetFallbacks: ["company-page"],
        href: "/entreprise",
      },
      { id: "logo", title: "Votre logo", body: "Importez votre logo pour vos PDF et la création des couleurs.", target: "company-logo" },
    ],
  },
  {
    id: "personalization",
    title: "Personnalisation & couleurs",
    body: "FACTURE PRO extrait automatiquement les couleurs de votre logo. Vous pouvez aussi choisir un modèle et ajuster la mise en page.",
    phases: [
      { id: "menu", title: "Ouvrir Design des documents", body: "Accédez à la personnalisation visuelle de vos documents.", target: "nav-personalization" },
      {
        id: "content",
        title: "Choisir et ajuster votre design",
        body: "Importez un logo, choisissez une proposition, puis ajustez les couleurs, le modèle et la mise en page.",
        target: "personalization-content",
        targetFallbacks: ["design-page"],
        href: "/entreprise/design",
      },
    ],
  },
  {
    id: "clients",
    title: "Gestion des clients",
    body: "Ajoutez vos clients, modifiez leurs coordonnées et retrouvez tout l'historique de leurs devis et factures.",
    phases: [
      { id: "menu", title: "Ouvrir Clients", body: "Retrouvez votre carnet clients dans le menu Clients.", target: "nav-clients" },
      {
        id: "add",
        title: "Ajouter un client",
        body: "Cliquez ici pour ajouter le nom, le téléphone et le quartier d'un nouveau client.",
        target: "clients-add",
        targetFallbacks: ["clients-page"],
        href: "/clients",
      },
      {
        id: "list",
        title: "Vos clients enregistrés",
        body: "Consultez, recherchez, modifiez ou supprimez vos clients ; leur historique documentaire est conservé.",
        target: "clients-list",
        targetFallbacks: ["clients-page"],
      },
    ],
  },
  {
    id: "products",
    title: "Produits et prestations",
    body: "Dans vos documents, ajoutez des produits ou prestations avec leur prix unitaire et choisissez parmi les unités métiers ou vos propres unités.",
    phases: [
      { id: "menu", title: "Créer un document", body: "Ouvrez un nouveau devis ou une nouvelle facture.", target: "nav-documents" },
      { id: "lines", title: "Prestations et articles", body: "Cette section contient vos lignes de produits et prestations.", target: "document-lines", href: "/documents/nouveau" },
      {
        id: "fields",
        title: "Désignation, quantité, unité et prix",
        body: "Renseignez la désignation, la quantité, l'unité, le prix unitaire et, si besoin, la remise.",
        target: "document-line-fields",
        targetFallbacks: ["document-lines"],
      },
      { id: "add", title: "Ajouter une ligne", body: "Cliquez ici pour ajouter un autre produit ou une autre prestation.", target: "document-line-add" },
    ],
  },
  {
    id: "devis",
    title: "Création d'un devis",
    body: "Sélectionnez un client, ajoutez vos lignes, appliquez une remise si besoin, vérifiez le total automatique et générez votre PDF.",
    phases: [
      { id: "menu", title: "Ouvrir Documents", body: "Revenez à vos documents ou créez-en un nouveau.", target: "nav-documents" },
      { id: "create", title: "Nouveau devis", body: "Ouvrez un document et choisissez le type Devis.", target: "create-document-btn", href: "/documents/nouveau?type=devis" },
      { id: "type", title: "Type Devis", body: "Vérifiez que le type Devis est sélectionné.", target: "document-type", targetFallbacks: ["document-form"] },
      { id: "form", title: "Renseigner le devis", body: "Choisissez le client, ajoutez vos lignes, appliquez une remise et vérifiez le total.", target: "document-form" },
      { id: "save", title: "Générer le PDF / enregistrer", body: "Enregistrez et numérotez le devis, puis téléchargez le PDF ou envoyez-le sur WhatsApp.", target: "document-save-btn", targetFallbacks: ["document-actions"] },
    ],
  },
  {
    id: "facture",
    title: "Création d'une facture",
    body: "Créez une facture directement ou transformez un devis accepté en facture en un seul clic, sans rien ressaisir.",
    phases: [
      { id: "menu", title: "Ouvrir Documents", body: "Créez une facture ou partez d'un devis accepté.", target: "nav-documents" },
      { id: "create", title: "Nouvelle facture", body: "Ouvrez un document et choisissez Facture ; ou transformez un devis accepté.", target: "create-document-btn", href: "/documents/nouveau?type=facture" },
      { id: "type", title: "Type Facture", body: "Vérifiez que le type Facture est sélectionné.", target: "document-type", targetFallbacks: ["document-form"] },
      { id: "form", title: "Renseigner la facture", body: "Choisissez le client, vérifiez l'échéance, les lignes, la remise et le total.", target: "document-form" },
      { id: "save", title: "Enregistrer la facture", body: "Enregistrez et numérotez la facture, puis téléchargez le PDF ou partagez-la.", target: "document-save-btn", targetFallbacks: ["document-actions"] },
    ],
  },
  {
    id: "share",
    title: "Partage et téléchargement",
    body: "Ouvrez un document pour télécharger le PDF, partager ou envoyer sur WhatsApp. Tous vos documents restent archivés ici.",
    phases: [
      { id: "menu", title: "Ouvrir Documents", body: "Retrouvez vos devis et factures archivés.", target: "nav-documents" },
      { id: "document", title: "Choisir un document", body: "Cliquez sur un document pour ouvrir son PDF et ses actions.", target: "documents-list", targetFallbacks: ["documents-page"], href: "/documents" },
    ],
  },
  {
    id: "finances",
    title: "Tableau de bord et finances",
    body: "Suivez votre chiffre d'affaires, les factures payées, impayées et les montants restants à recevoir en temps réel.",
    phases: [
      { id: "menu", title: "Tableau de bord", body: "Revenez à votre vue d'ensemble.", target: "nav-dashboard" },
      {
        id: "stats",
        title: "Indicateurs financiers",
        body: "Consultez le chiffre d'affaires, le montant encaissé, le reste à recevoir et vos documents.",
        target: "dashboard-stats",
        targetFallbacks: ["dashboard-hero"],
        href: "/tableau-de-bord",
      },
    ],
  },
  {
    id: "abonnement",
    title: "Abonnement et assistance",
    body: "Consultez la date d'expiration de votre abonnement (2 000 FCFA/mois), activez un code et accédez à l'aide à tout moment.",
    phases: [
      { id: "menu", title: "Ouvrir Abonnement", body: "Retrouvez votre formule, votre statut et vos commandes.", target: "nav-subscription" },
      { id: "status", title: "Votre statut d'abonnement", body: "Consultez l'activation, la date d'expiration et les avantages inclus.", target: "subscription-status", href: "/abonnement" },
      { id: "payment", title: "Payer par Mobile Money", body: "Envoyez votre paiement, puis déclarez la référence et les informations demandées.", target: "subscription-payment", targetFallbacks: ["subscription-actions"] },
      { id: "code", title: "Saisir un code d'activation", body: "Si vous avez reçu un code, saisissez-le ici pour renouveler votre abonnement.", target: "subscription-code", targetFallbacks: ["subscription-actions"] },
    ],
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
