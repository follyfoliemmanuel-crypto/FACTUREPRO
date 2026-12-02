/**
 * Les trois styles de documents. Chacun traduit la MÊME palette en choix
 * de mise en page. Le rendu PDF ne lit que l'objet DocumentTheme.
 */
import { mix } from "./color";
import type { BrandPalette, DocumentStyleId, DocumentTheme } from "./types";

export const STYLE_IDS: DocumentStyleId[] = ["classique", "moderne", "elegant"];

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
