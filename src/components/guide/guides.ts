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
    title: "Créez vos premiers documents",
    body: "Exemple concret : envoyez un devis, transformez-le en facture quand le travail est accepté, puis suivez le paiement.",
    phases: [
      { id: "menu", title: "Commencer", body: "Votre tableau de bord rassemble ce qu'il faut faire, ce que vous avez facturé et ce que vous restez à encaisser.", target: "nav-dashboard" },
      {
        id: "page",
        title: "Que faire maintenant ?",
        body: "Choisissez Nouveau devis, Nouvelle facture ou un raccourci. Vous pouvez aussi reprendre un document déjà créé.",
        target: "dashboard-hero",
        targetFallbacks: ["dashboard-stats"],
        href: "/tableau-de-bord",
      },
    ],
  },
  {
    id: "notifications",
    title: "Ne ratez rien",
    body: "Exemple : savoir quand un paiement est validé, qu'un code d'activation est disponible ou que votre abonnement approche de son expiration.",
    phases: [
      {
        id: "bell",
        title: "La cloche",
        body: "Cliquez ici. La pastille indique combien de messages ne sont pas encore lus.",
        target: "notifications-bell",
        href: "/tableau-de-bord",
      },
      {
        id: "panel",
        title: "Lire et agir",
        body: "Cliquez un message pour lire tout son texte. Marquez comme lu, ouvrez la rubrique concernée ou choisissez Tout lire.",
        target: "notifications-panel",
      },
    ],
  },
  {
    id: "menu",
    title: "Trouvez chaque rubrique",
    body: "Documents, Clients, Dépenses, Rapports, Mon entreprise, Abonnement, Paramètres, Aide… tout est accessible.",
    phases: [
      {
        id: "toggle",
        title: "Ouvrir le menu",
        body: "Réduisez ou déployez le menu sur ordinateur ; sur téléphone ou tablette, touchez Ouvrir le menu puis choisissez une rubrique.",
        target: "sidebar-toggle",
        href: "/tableau-de-bord",
      },
    ],
  },
  {
    id: "company",
    title: "Faites apparaître votre entreprise",
    body: "Votre nom, téléphone, adresse, ville et logo apparaissent sur chaque devis et facture.",
    phases: [
      { id: "menu", title: "Ouvrir Mon entreprise", body: "Ouvrez la page qui contient les informations affichées sur vos documents.", target: "nav-company" },
      {
        id: "form",
        title: "Remplir votre fiche",
        body: "Renseignez votre nom, votre téléphone, votre adresse et votre ville, puis cliquez Enregistrer.",
        target: "company-name",
        targetFallbacks: ["company-form"],
        href: "/entreprise",
      },
      { id: "logo", title: "Importer votre logo", body: "Cliquez ici pour ajouter votre logo sur vos PDF et servir de base aux couleurs.", target: "company-logo" },
    ],
  },
  {
    id: "personalization",
    title: "Choisissez l'allure de vos documents",
    body: "Reprenez les couleurs de votre logo, choisissez un modèle et ajustez la présentation de vos devis et factures.",
    phases: [
      { id: "menu", title: "Ouvrir Design des documents", body: "Accédez à la personnalisation visuelle.", target: "nav-personalization" },
      {
        id: "content",
        title: "Appliquer un modèle",
        body: "Une proposition est proposée. Cliquez Appliquer ce design ; choisissez Devis, Factures ou Devis et factures, puis ajustez si besoin.",
        target: "personalization-apply",
        targetFallbacks: ["personalization-content"],
        href: "/entreprise/design",
      },
    ],
  },
  {
    id: "clients",
    title: "Gardez vos clients à portée",
    body: "Exemple : enregistrez Couture Ama une fois, puis retrouvez-la pour chaque devis sans ressaisir ses coordonnées.",
    phases: [
      { id: "menu", title: "Ouvrir Clients", body: "Retrouvez votre carnet clients.", target: "nav-clients" },
      {
        id: "add",
        title: "Ajouter un client",
        body: "Cliquez Ajouter un client. Le nom suffit ; téléphone et quartier sont facultatifs. Puis cliquez Enregistrer.",
        target: "clients-add",
        href: "/clients",
      },
      {
        id: "list",
        title: "Retrouver et modifier",
        body: "Recherchez un client, modifiez ses coordonnées ou consultez son historique de devis et factures.",
        target: "clients-list",
      },
    ],
  },
  {
    id: "products",
    title: "Facturez produits et prestations",
    body: "Exemple : Pose de carrelage · quantité 2 · unité m² · prix unitaire 5 000 FCFA. Un autre produit peut être ajouté sur une autre ligne.",
    phases: [
      { id: "menu", title: "Créer un document", body: "Ouvrez un nouveau devis ou une nouvelle facture.", target: "nav-documents" },
      { id: "lines", title: "Prestations et articles", body: "Cette section contient vos lignes de produits et prestations.", target: "document-lines", href: "/documents/nouveau" },
      {
        id: "fields",
        title: "Remplir une ligne",
        body: "Désignation, quantité, unité métier ou unité libre, prix unitaire ; remise facultative. Le total de la ligne se calcule.",
        target: "document-line-fields",
        targetFallbacks: ["document-lines"],
      },
      { id: "add", title: "Ajouter une ligne", body: "Cliquez Ajouter une ligne pour ajouter un autre produit ou une autre prestation.", target: "document-line-add" },
    ],
  },
  {
    id: "devis",
    title: "Envoyez un devis au client",
    body: "Choisissez un client, décrivez le travail, appliquez une remise si besoin, vérifiez le total et envoyez le PDF.",
    phases: [
      { id: "menu", title: "Ouvrir Documents", body: "Retrouvez vos documents ou créez-en un nouveau.", target: "nav-documents" },
      { id: "create", title: "Nouveau devis", body: "Ouvrez un document puis vérifiez que le type choisi est Devis.", target: "create-document-btn", href: "/documents/nouveau?type=devis" },
      { id: "type", title: "Type Devis", body: "Vérifiez que Devis est sélectionné.", target: "document-type", targetFallbacks: ["document-form"] },
      { id: "form", title: "Remplir le devis", body: "Choisissez un client ou saisissez son nom. Ajoutez vos lignes, une remise éventuelle, vos notes ; vérifiez Sous-total / Remise / Total.", target: "document-client-name", targetFallbacks: ["document-client", "document-form"] },
      { id: "save", title: "Envoyer le devis", body: "Cliquez Enregistrer et numéroter ; puis Télécharger le PDF, Partager ou Envoyer sur WhatsApp.", target: "document-save-btn", targetFallbacks: ["document-actions"] },
    ],
  },
  {
    id: "facture",
    title: "Facturez un travail terminé",
    body: "Créez une facture directement ou, sur un devis accepté, choisissez Transformer en facture sans rien ressaisir.",
    phases: [
      { id: "menu", title: "Ouvrir Documents", body: "Créez une facture ou retrouvez un devis accepté.", target: "nav-documents" },
      { id: "create", title: "Nouvelle facture", body: "Pour une facture vierge, ouvrez un document puis choisissez Facture.", target: "create-document-btn", href: "/documents/nouveau?type=facture" },
      { id: "type", title: "Type Facture", body: "Vérifiez que Facture est sélectionné.", target: "document-type", targetFallbacks: ["document-form"] },
      { id: "form", title: "Remplir la facture", body: "Choisissez le client ; vérifiez Date, Date d'échéance, lignes, remise, notes et total.", target: "document-client-name", targetFallbacks: ["document-client", "document-form"] },
      { id: "save", title: "Faire payer", body: "Enregistrez et numérotez ; téléchargez le PDF ou partagez / envoyez sur WhatsApp. Suivez ensuite Payée ou impayée.", target: "document-save-btn", targetFallbacks: ["document-actions"] },
    ],
  },
  {
    id: "share",
    title: "Envoyez le document au client",
    body: "Ouvrez un devis ou une facture : téléchargez le PDF, partagez-le ou envoyez-le sur WhatsApp. Tout reste archivé.",
    phases: [
      { id: "menu", title: "Ouvrir Documents", body: "Retrouvez vos devis et factures archivés.", target: "nav-documents" },
      { id: "document", title: "Choisir un document", body: "Cliquez un document. Dans sa page, choisissez Télécharger le PDF, Partager ou Envoyer sur WhatsApp.", target: "documents-list", href: "/documents" },
    ],
  },
  {
    id: "finances",
    title: "Sachez où vous en êtes",
    body: "Voyez ce que vous avez facturé, ce qui est encaissé et ce qui reste à recevoir.",
    phases: [
      { id: "menu", title: "Tableau de bord", body: "Revenez à votre vue d'ensemble.", target: "nav-dashboard" },
      {
        id: "stats",
        title: "Comprendre les chiffres",
        body: "Chiffre d'affaires · Montant encaissé · Reste à recevoir · Factures & devis. Dans Documents, choisissez À encaisser ou Payées.",
        target: "dashboard-stat-card",
        targetFallbacks: ["dashboard-stats", "dashboard-hero"],
        href: "/tableau-de-bord",
      },
    ],
  },
  {
    id: "abonnement",
    title: "Renouvelez votre abonnement",
    body: "Formule 2 000 FCFA / mois · 30 jours. Consultez votre expiration, payez par Flooz / TMoney ou saisissez un code.",
    phases: [
      { id: "menu", title: "Ouvrir Abonnement", body: "Retrouvez votre formule, votre statut et vos commandes.", target: "nav-subscription" },
      { id: "status", title: "Votre statut", body: "Consultez si l'abonnement est actif, sa date d'expiration et les avantages inclus.", target: "subscription-status", href: "/abonnement" },
      { id: "payment", title: "1. Payer par Mobile Money", body: "Envoyez les 2 000 FCFA, puis déclarez Flooz / TMoney, le numéro utilisé, une référence et les informations demandées.", target: "subscription-payment" },
      { id: "code", title: "2. Saisir un code d'activation", body: "Si FACTURE PRO vous envoie un code, saisissez-le ici. Vos jours restants peuvent être prolongés.", target: "subscription-code" },
    ],
  },
];

export const GUIDES: GuideDef[] = [
  {
    id: FIRST_GUIDE_ID,
    title: "Apprendre à utiliser FACTURE PRO",
    description: "Scénario simple : présenter votre entreprise, ajouter un client, créer un devis, facturer, envoyer, suivre et renouveler.",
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
