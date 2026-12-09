/**
 * Les trois styles de documents. Chacun traduit la MÊME palette en choix
 * de mise en page. Le rendu PDF ne lit que l'objet DocumentTheme.
 */
import { mix } from "./color";
import type { BrandPalette, DocumentStyleId, DocumentTheme } from "./types";

export const STYLE_IDS: DocumentStyleId[] = [
  "classique",
  "moderne",
  "elegant",
  "compact",
  "audace",
  "editorial",
  "contraste",
  "douceur",
  "cadre",
  "signature",
  "minimaliste",
  "corporate",
];

export const STYLE_META: Record<DocumentStyleId, { name: string; description: string; idealFor: string }> = {
  classique: {
    name: "Classique",
    description: "Sobre et professionnel, en-tête structuré, total bien identifiable.",
    idealFor: "Artisans, mécaniciens, électriciens, plombiers, fournisseurs",
  },
  moderne: {
    name: "Moderne",
    description: "Plus graphique : bandeau de couleur, encadrés arrondis, total mis en valeur.",
    idealFor: "Boutiques, commerces, prestataires de services",
  },
  elegant: {
    name: "Élégant",
    description: "Minimaliste, beaucoup d'espace, couleurs discrètes et bordures fines.",
    idealFor: "Coiffure, couture, décoration, prestations haut de gamme",
  },
  compact: {
    name: "Compact",
    description: "Dense et net : marges réduites, lignes fines, idéal pour les longues listes.",
    idealFor: "Quincailleries, pièces détachées, grossistes, chantiers",
  },
  audace: {
    name: "Audace",
    description: "Grand bandeau de couleur, titre imposant et total en bloc contrasté.",
    idealFor: "Événementiel, communication, créatifs, jeunes entreprises",
  },
  editorial: {
    name: "Éditorial",
    description: "En-tête centré, titres en serif et lignes fines : une allure de journal.",
    idealFor: "Rédaction, formation, conseil, architecture",
  },
  contraste: {
    name: "Contraste",
    description: "Aplats francs, bordures marquées et total plein : très lisible.",
    idealFor: "Transport, logistique, BTP, artisans pressés",
  },
  douceur: {
    name: "Douceur",
    description: "Encadrés arrondis et fonds très clairs, sans agressivité visuelle.",
    idealFor: "Beauté, bien-être, restauration, petite enfance",
  },
  cadre: {
    name: "Cadre",
    description: "Tout est encadré à la règle : cases nettes, lignes franches, style formulaire.",
    idealFor: "Administratif, associations, écoles, prestations publiques",
  },
  minimaliste: {
    name: "Minimaliste",
    description: "Très sobre, espace aéré, bordures discrètes, structure réduite.",
    idealFor: "Petites entreprises, prestations simples, documents épurés",
  },
  corporate: {
    name: "Corporate",
    description: "Structure entreprise, en-tête renforcé, tableau contrasté, total encadré.",
    idealFor: "PME, facturation récurrente, équipes, prestations professionnelles",
  },
  signature: {
    name: "Signature",
    description: "Centré, aéré et typographique : la mise en page la plus haut de gamme.",
    idealFor: "Photographes, designers, consultants, prestations premium",
  },
  boutique: {
    name: "Boutique",
    description: "En-tête centré façon enseigne, tableau rayé et total en bloc : commerce moderne.",
    idealFor: "Boutiques, commerces, e-commerce, livraisons",
  },
  atelier: {
    name: "Atelier",
    description: "Bandeau compact, lignes directes et total franc : rapide à lire et à envoyer.",
    idealFor: "Dépannages, livraisons, prestations express",
  },
  artisan: {
    name: "Artisan",
    description: "Carte entreprise pleine couleur, titre serif et total en lignes fines.",
    idealFor: "Artisans, menuisiers, services de proximité",
  },
  btp: {
    name: "Chantier",
    description: "En-tête encadré, grille marquée et total plein : pensé pour les devis détaillés.",
    idealFor: "BTP, construction, électricité, plomberie",
  },
  tech: {
    name: "Tech",
    description: "Typographie monospace, en-tête inversé et tableau contrasté.",
    idealFor: "Informatique, agences web, support technique",
  },
};

export function buildTheme(style: DocumentStyleId, p: BrandPalette): DocumentTheme {
  const meta = STYLE_META[style];
  const base = { id: style, name: meta.name, description: meta.description, palette: p };

  switch (style) {
    case "moderne":
      return {
        ...base,
        fonts: { heading: "Helvetica-Bold", headingBold: "Helvetica-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "band",
        title: { color: p.onPrimary, size: 22, letterSpacing: 0.5, uppercase: true },
        accentBar: { color: p.accent, height: 4 },
        table: {
          headerBg: p.tableHeaderBg,
          headerText: p.tableHeaderText,
          headerBorder: p.tableHeaderBg,
          rowAltBg: p.boxBg,
          rowBorder: p.border,
          borderWidth: 0,
        },
        box: { bg: p.boxBg, border: p.boxBorder, borderWidth: 0, radius: 6, labelColor: p.primaryText },
        total: { variant: "block", bg: p.totalBg, text: p.totalText, label: p.totalText, rule: p.accent },
        pagePadding: 36,
        sectionGap: 18,
      };
    case "elegant":
      return {
        ...base,
        fonts: { heading: "Times-Roman", headingBold: "Times-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "minimal",
        title: { color: p.primaryText, size: 24, letterSpacing: 3, uppercase: true },
        accentBar: null,
        table: {
          headerBg: null,
          headerText: p.primaryText,
          headerBorder: p.primaryText,
          rowAltBg: null,
          rowBorder: mix(p.border, p.background, 0.2),
          borderWidth: 0.5,
        },
        box: { bg: null, border: p.border, borderWidth: 0.5, radius: 0, labelColor: p.textMuted },
        total: { variant: "lines", bg: null, text: p.primaryText, label: p.textMuted, rule: p.primaryText },
        pagePadding: 48,
        sectionGap: 26,
      };
    case "compact":
      return {
        ...base,
        fonts: { heading: "Helvetica-Bold", headingBold: "Helvetica-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "structured",
        title: { color: p.primaryText, size: 17, letterSpacing: 0.4, uppercase: true },
        accentBar: { color: p.primary, height: 1 },
        table: {
          headerBg: p.tableHeaderBg,
          headerText: p.tableHeaderText,
          headerBorder: p.tableHeaderBg,
          rowAltBg: null,
          rowBorder: p.border,
          borderWidth: 0.4,
        },
        box: { bg: p.boxBg, border: p.boxBorder, borderWidth: 0.4, radius: 0, labelColor: p.secondaryText },
        total: { variant: "filled", bg: p.totalBg, text: p.totalText, label: p.totalText, rule: p.primary },
        pagePadding: 28,
        sectionGap: 12,
      };
    case "audace":
      return {
        ...base,
        fonts: { heading: "Helvetica-Bold", headingBold: "Helvetica-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "band",
        title: { color: p.onPrimary, size: 27, letterSpacing: 1.5, uppercase: true },
        accentBar: { color: p.accent, height: 6 },
        table: {
          headerBg: p.tableHeaderBg,
          headerText: p.tableHeaderText,
          headerBorder: p.tableHeaderBg,
          rowAltBg: p.boxBg,
          rowBorder: p.border,
          borderWidth: 0,
        },
        box: { bg: p.boxBg, border: p.boxBorder, borderWidth: 0, radius: 10, labelColor: p.secondaryText },
        total: { variant: "block", bg: p.primaryFill, text: p.onPrimary, label: p.onPrimary, rule: p.accent },
        pagePadding: 38,
        sectionGap: 20,
      };
    case "editorial":
      return {
        ...base,
        fonts: { heading: "Times-Roman", headingBold: "Times-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "minimal",
        title: { color: p.text, size: 27, letterSpacing: 4, uppercase: false },
        accentBar: null,
        table: {
          headerBg: null,
          headerText: p.text,
          headerBorder: p.border,
          rowAltBg: null,
          rowBorder: p.border,
          borderWidth: 0.5,
        },
        box: { bg: null, border: p.border, borderWidth: 0.5, radius: 0, labelColor: p.textMuted },
        total: { variant: "lines", bg: null, text: p.text, label: p.textMuted, rule: p.text },
        pagePadding: 52,
        sectionGap: 26,
      };
    case "contraste":
      return {
        ...base,
        fonts: { heading: "Helvetica-Bold", headingBold: "Helvetica-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "split",
        title: { color: p.onPrimary, size: 22, letterSpacing: 1, uppercase: true },
        accentBar: { color: p.primary, height: 3 },
        table: {
          headerBg: p.primaryFill,
          headerText: p.onPrimary,
          headerBorder: p.primaryFill,
          rowAltBg: null,
          rowBorder: p.primaryFill,
          borderWidth: 0.75,
        },
        box: { bg: null, border: p.primaryFill, borderWidth: 1, radius: 0, labelColor: p.secondaryText },
        total: { variant: "filled", bg: p.primaryFill, text: p.onPrimary, label: p.onPrimary, rule: p.accent },
        pagePadding: 36,
        sectionGap: 18,
      };
    case "douceur":
      return {
        ...base,
        fonts: { heading: "Helvetica-Bold", headingBold: "Helvetica-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "structured",
        title: { color: p.primaryText, size: 21, letterSpacing: 0.8, uppercase: false },
        accentBar: null,
        table: {
          headerBg: p.boxBg,
          headerText: p.primaryText,
          headerBorder: p.boxBorder,
          rowAltBg: p.boxBg,
          rowBorder: p.boxBorder,
          borderWidth: 0,
        },
        box: { bg: p.boxBg, border: p.boxBorder, borderWidth: 0, radius: 12, labelColor: p.secondaryText },
        total: { variant: "block", bg: p.boxBg, text: p.primaryText, label: p.secondaryText, rule: p.accent },
        pagePadding: 40,
        sectionGap: 20,
      };
    case "cadre":
      return {
        ...base,
        fonts: { heading: "Helvetica-Bold", headingBold: "Helvetica-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "stamp",
        title: { color: p.primaryText, size: 20, letterSpacing: 2, uppercase: true },
        accentBar: null,
        table: {
          headerBg: null,
          headerText: p.primaryText,
          headerBorder: p.primaryText,
          rowAltBg: null,
          rowBorder: p.border,
          borderWidth: 1,
        },
        box: { bg: null, border: p.primaryText, borderWidth: 1, radius: 0, labelColor: p.primaryText },
        total: { variant: "lines", bg: null, text: p.primaryText, label: p.textMuted, rule: p.primaryText },
        pagePadding: 42,
        sectionGap: 20,
      };
    case "signature":
      return {
        ...base,
        fonts: { heading: "Times-Roman", headingBold: "Times-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "minimal",
        title: { color: p.primaryText, size: 26, letterSpacing: 5, uppercase: false },
        accentBar: null,
        table: {
          headerBg: null,
          headerText: p.secondaryText,
          headerBorder: p.secondaryText,
          rowAltBg: null,
          rowBorder: p.border,
          borderWidth: 0.5,
        },
        box: { bg: null, border: p.border, borderWidth: 0.5, radius: 0, labelColor: p.secondaryText },
        total: { variant: "filled", bg: p.totalBg, text: p.totalText, label: p.totalText, rule: p.accent },
        pagePadding: 50,
        sectionGap: 24,
      };
    case "minimaliste":
      return {
        ...base,
        fonts: { heading: "Helvetica", headingBold: "Helvetica-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "minimal",
        title: { color: p.primaryText, size: 15, letterSpacing: 2, uppercase: false },
        accentBar: null,
        table: { headerBg: null, headerText: p.textMuted, headerBorder: p.border, rowAltBg: null, rowBorder: p.border, borderWidth: 0.35 },
        box: { bg: null, border: p.border, borderWidth: 0, radius: 0, labelColor: p.textMuted },
        total: { variant: "lines", bg: null, text: p.text, label: p.textMuted, rule: p.border },
        pagePadding: 32,
        sectionGap: 12,
      };
    case "corporate":
      return {
        ...base,
        fonts: { heading: "Helvetica-Bold", headingBold: "Helvetica-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "structured",
        title: { color: p.primaryText, size: 22, letterSpacing: 1.5, uppercase: true },
        accentBar: { color: p.secondary, height: 4 },
        table: { headerBg: p.primaryFill, headerText: p.onPrimary, headerBorder: p.primaryFill, rowAltBg: p.boxBg, rowBorder: p.border, borderWidth: 0.6 },
        box: { bg: p.boxBg, border: p.boxBorder, borderWidth: 0.75, radius: 2, labelColor: p.primaryText },
        total: { variant: "filled", bg: p.totalBg, text: p.totalText, label: p.totalText, rule: p.primary, },
        pagePadding: 42,
        sectionGap: 20,
      };
    case "boutique":
      return {
        ...base,
        fonts: { heading: "Helvetica-Bold", headingBold: "Helvetica-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "masthead",
        title: { color: p.primaryText, size: 26, letterSpacing: 2.5, uppercase: true },
        accentBar: { color: p.primary, height: 3 },
        table: {
          headerBg: p.tableHeaderBg,
          headerText: p.tableHeaderText,
          headerBorder: p.tableHeaderBg,
          rowAltBg: p.boxBg,
          rowBorder: p.border,
          borderWidth: 0,
        },
        box: { bg: p.boxBg, border: p.boxBorder, borderWidth: 0, radius: 8, labelColor: p.secondaryText },
        total: { variant: "block", bg: p.totalBg, text: p.totalText, label: p.totalText, rule: p.accent },
        pagePadding: 38,
        sectionGap: 18,
      };
    case "atelier":
      return {
        ...base,
        fonts: { heading: "Helvetica-Bold", headingBold: "Helvetica-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "band",
        title: { color: p.onPrimary, size: 17, letterSpacing: 1, uppercase: true },
        accentBar: { color: p.accent, height: 2 },
        table: {
          headerBg: p.tableHeaderBg,
          headerText: p.tableHeaderText,
          headerBorder: p.tableHeaderBg,
          rowAltBg: null,
          rowBorder: p.border,
          borderWidth: 0.4,
        },
        box: { bg: null, border: p.border, borderWidth: 0.4, radius: 2, labelColor: p.textMuted },
        total: { variant: "filled", bg: p.totalBg, text: p.totalText, label: p.totalText, rule: p.primary },
        pagePadding: 28,
        sectionGap: 10,
      };
    case "artisan":
      return {
        ...base,
        fonts: { heading: "Times-Bold", headingBold: "Times-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "duo",
        title: { color: p.primaryText, size: 22, letterSpacing: 0.5, uppercase: false },
        accentBar: { color: p.accent, height: 3 },
        table: {
          headerBg: null,
          headerText: p.primaryText,
          headerBorder: p.primaryText,
          rowAltBg: null,
          rowBorder: p.border,
          borderWidth: 0.6,
        },
        box: { bg: p.boxBg, border: p.boxBorder, borderWidth: 0.5, radius: 4, labelColor: p.secondaryText },
        total: { variant: "lines", bg: null, text: p.primaryText, label: p.textMuted, rule: p.primaryText },
        pagePadding: 40,
        sectionGap: 20,
      };
    case "btp":
      return {
        ...base,
        fonts: { heading: "Helvetica-Bold", headingBold: "Helvetica-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "blueprint",
        title: { color: p.primaryText, size: 20, letterSpacing: 1.2, uppercase: true },
        accentBar: { color: p.secondary, height: 4 },
        table: {
          headerBg: p.boxBg,
          headerText: p.text,
          headerBorder: p.primaryText,
          rowAltBg: null,
          rowBorder: p.primaryText,
          borderWidth: 1,
        },
        box: { bg: null, border: p.primaryText, borderWidth: 1, radius: 0, labelColor: p.primaryText },
        total: { variant: "filled", bg: p.totalBg, text: p.totalText, label: p.totalText, rule: p.secondary },
        pagePadding: 36,
        sectionGap: 16,
      };
    case "tech":
      return {
        ...base,
        fonts: { heading: "Courier-Bold", headingBold: "Courier-Bold", body: "Courier", bodyBold: "Courier-Bold" },
        header: "split",
        title: { color: p.onPrimary, size: 18, letterSpacing: 0.8, uppercase: true },
        accentBar: { color: p.accent, height: 2 },
        table: {
          headerBg: p.primaryFill,
          headerText: p.onPrimary,
          headerBorder: p.primaryFill,
          rowAltBg: p.boxBg,
          rowBorder: p.border,
          borderWidth: 0.4,
        },
        box: { bg: p.boxBg, border: p.boxBorder, borderWidth: 0.6, radius: 2, labelColor: p.secondaryText },
        total: { variant: "block", bg: p.totalBg, text: p.totalText, label: p.totalText, rule: p.accent },
        pagePadding: 34,
        sectionGap: 16,
      };
    case "classique":
    default:
      return {
        ...base,
        id: "classique",
        fonts: { heading: "Helvetica-Bold", headingBold: "Helvetica-Bold", body: "Helvetica", bodyBold: "Helvetica-Bold" },
        header: "structured",
        title: { color: p.primaryText, size: 20, letterSpacing: 1, uppercase: true },
        accentBar: { color: p.primary, height: 2 },
        table: {
          headerBg: p.tableHeaderBg,
          headerText: p.tableHeaderText,
          headerBorder: p.tableHeaderBg,
          rowAltBg: null,
          rowBorder: p.border,
          borderWidth: 0.75,
        },
        box: { bg: p.boxBg, border: p.boxBorder, borderWidth: 0.75, radius: 2, labelColor: p.secondaryText },
        total: { variant: "filled", bg: p.totalBg, text: p.totalText, label: p.totalText, rule: p.primary },
        pagePadding: 36,
        sectionGap: 16,
      };
  }
}

export function buildAllThemes(p: BrandPalette): DocumentTheme[] {
  return STYLE_IDS.map((id) => buildTheme(id, p));
}
