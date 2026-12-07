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

export const GUIDES: GuideDef[] = [
  {
    id: "decouverte",
    title: "Découverte du tableau de bord",
    description: "Apprenez à repérer les informations essentielles.",
    steps: [
      {
        id: "welcome",
        title: "Bienvenue sur FACTURE PRO",
        body: "Je vais vous montrer les éléments clés de votre espace. Vous pouvez passer à tout moment.",
        target: "nav-dashboard",
        href: "/tableau-de-bord",
      },
      {
        id: "create",
        title: "Créer un document",
        body: "Cliquez ici pour créer un devis ou une facture rapidement.",
        target: "create-document-btn",
        href: "/documents/nouveau",
      },
      {
        id: "end",
        title: "C’est terminé",
        body: "Vous pouvez relancer ce guide depuis le bouton d’aide en bas à droite.",
      },
    ],
  },
];
