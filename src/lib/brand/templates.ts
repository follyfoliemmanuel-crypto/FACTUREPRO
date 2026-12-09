import type { DocumentStyleId } from "./types";

export type TemplateCategoryId =
  | "professionnel"
  | "moderne"
  | "elegant"
  | "creatif"
  | "compact"
  | "metier";

export interface DocumentTemplateItem {
  id: string;
  name: string;
  category: TemplateCategoryId;
  styleId: DocumentStyleId;
  description: string;
  idealFor: string;
  badge?: string;
  docKinds: ("devis" | "facture")[];
  preset?: {
    fontFamily?: "Helvetica" | "Times-Roman" | "Courier";
    itemsTable?: "simple" | "striped" | "bordered";
    companyPosition?: "left" | "right";
    clientPosition?: "left" | "right" | "full";
    totalsPosition?: "right" | "left" | "center";
  };
}

export const TEMPLATE_CATEGORIES: { id: TemplateCategoryId | "all"; label: string }[] = [
  { id: "all", label: "Tous les modèles" },
  { id: "professionnel", label: "Professionnels" },
  { id: "moderne", label: "Modernes" },
  { id: "elegant", label: "Élégants" },
  { id: "creatif", label: "Créatifs" },
  { id: "compact", label: "Compacts" },
  { id: "metier", label: "Métiers" },
];

export const DOCUMENT_TEMPLATES: DocumentTemplateItem[] = [
  // A. Professionnels
  {
    id: "corp-classic",
    name: "Corporate Classic",
    category: "professionnel",
    styleId: "classique",
    description: "En-tête structuré, hiérarchie nette et total encadré.",
    idealFor: "PME, fournisseurs, prestations B2B",
    badge: "Populaire",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "simple", companyPosition: "left", totalsPosition: "right" },
  },
  {
    id: "corp-executive",
    name: "Executive Pro",
    category: "professionnel",
    styleId: "corporate",
    description: "Bandeau renforcé, tableau contrasté et bloc total affirmé.",
    idealFor: "Directions, cabinets, facturation récurrente",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "striped", companyPosition: "left", totalsPosition: "right" },
  },
  {
    id: "corp-formal",
    name: "Formel Administratif",
    category: "professionnel",
    styleId: "cadre",
    description: "Cases délimitées à la règle, style dossier officiel.",
    idealFor: "Associations, écoles, marchés publics",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "bordered", companyPosition: "left", clientPosition: "full" },
  },

  // B. Modernes
  {
    id: "modern-band",
    name: "Modern Grid",
    category: "moderne",
    styleId: "moderne",
    description: "Bandeau coloré adapté à votre logo et encadrés arrondis.",
    idealFor: "Agences, commerces, prestataires modernes",
    badge: "Recommandé",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "striped", companyPosition: "left", totalsPosition: "right" },
  },
  {
    id: "modern-minimal",
    name: "Minimal Épuré",
    category: "moderne",
    styleId: "minimaliste",
    description: "Beaucoup d'espace blanc, bordures fines et lecture immédiate.",
    idealFor: "Consultants, freelances, services rapides",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "simple", companyPosition: "left", totalsPosition: "right" },
  },
  {
    id: "modern-swiss",
    name: "Swiss Clean",
    category: "moderne",
    styleId: "contraste",
    description: "Grille rigoureuse, aplats nets et contraste élevé.",
    idealFor: "Informatique, logistique, services techniques",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "bordered", companyPosition: "left", totalsPosition: "right" },
  },

  // C. Élégants
  {
    id: "elegant-serif",
    name: "Éditorial Serif",
    category: "elegant",
    styleId: "editorial",
    description: "En-tête centré et typographie serif raffinée.",
    idealFor: "Architecture, conseil, formation, rédaction",
    docKinds: ["devis", "facture"],
    preset: { fontFamily: "Times-Roman", itemsTable: "simple", totalsPosition: "right" },
  },
  {
    id: "elegant-signature",
    name: "Signature Premium",
    category: "elegant",
    styleId: "signature",
    description: "Présentation centrée haut de gamme avec finitions soignées.",
    idealFor: "Photographes, designers, événementiel",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "simple", totalsPosition: "center" },
  },
  {
    id: "elegant-soft",
    name: "Douceur Atelier",
    category: "elegant",
    styleId: "douceur",
    description: "Encadrés doux et teintes pastel issues de votre logo.",
    idealFor: "Beauté, coiffure, couture, restauration",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "striped", totalsPosition: "right" },
  },

  // D. Créatifs
  {
    id: "creative-bold",
    name: "Creative Bold",
    category: "creatif",
    styleId: "audace",
    description: "Grand bandeau de marque, titre fort et bloc total contrasté.",
    idealFor: "Studios créatifs, communication, imprimerie",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "striped", companyPosition: "left", totalsPosition: "right" },
  },
  {
    id: "creative-studio",
    name: "Studio Inverse",
    category: "creatif",
    styleId: "moderne",
    description: "Identité visuelle inversée à droite pour se démarquer.",
    idealFor: "Designers, agences web, vidéastes",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "simple", companyPosition: "right", clientPosition: "left" },
  },

  // E. Compacts
  {
    id: "compact-dense",
    name: "Compact Multi-lignes",
    category: "compact",
    styleId: "compact",
    description: "Marges réduites et lignes serrées pour 20+ articles.",
    idealFor: "Quincailleries, grossistes, pièces détachées",
    badge: "Longues listes",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "striped", totalsPosition: "right" },
  },
  {
    id: "compact-quick",
    name: "Facture Express",
    category: "compact",
    styleId: "atelier",
    description: "Format direct et léger, idéal pour l'envoi WhatsApp.",
    idealFor: "Boutiques, livraisons rapides, dépannages",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "simple", totalsPosition: "right" },
  },

  // F. Métiers (Togo / Afrique de l'Ouest)
  {
    id: "metier-btp",
    name: "Bâtiment & Construction",
    category: "metier",
    styleId: "btp",
    description: "Adapté aux devis détaillés de chantier, matériaux et main-d'œuvre.",
    idealFor: "Maçons, électriciens, plombiers, BTP",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "bordered", clientPosition: "full", totalsPosition: "right" },
  },
  {
    id: "metier-commerce",
    name: "Commerce & Boutique",
    category: "metier",
    styleId: "boutique",
    description: "Clair et accueillant avec mise en avant des paiements Flooz/TMoney.",
    idealFor: "Boutiques, magasins, revendeurs",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "striped", totalsPosition: "right" },
  },
  {
    id: "metier-artisan",
    name: "Artisan & Service",
    category: "metier",
    styleId: "artisan",
    description: "Simple, rassurant et lisible sur téléphone comme sur papier A4.",
    idealFor: "Menuisiers, mécaniciens, réparateurs, prestataires",
    docKinds: ["devis", "facture"],
    preset: { itemsTable: "simple", totalsPosition: "right" },
  },
  {
    id: "metier-it",
    name: "Informatique & Tech",
    category: "metier",
    styleId: "tech",
    description: "Typographie technique et tableau net pour licences et prestations.",
    idealFor: "Développeurs, intégrateurs, maintenance IT",
    docKinds: ["devis", "facture"],
    preset: { fontFamily: "Courier", itemsTable: "striped", totalsPosition: "right" },
  },
];
