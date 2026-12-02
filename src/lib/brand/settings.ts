/**
 * Logique des préférences de marque : palette active, changement de logo,
 * restauration, régénération. Fonctions pures (état immuable).
 */
import { normalizeHex } from "./color";
import { defaultBrandSettings } from "./defaults";
import { buildPalette, pickRoles } from "./palette";
import { buildTheme } from "./styles";
import type { BrandPalette, BrandSettings, ColorAnalysis, DocumentStyleId, DocumentTheme, ManualColors } from "./types";

export type DocType = "devis" | "facture";

export function activePalette(s: BrandSettings): BrandPalette {
  return buildPalette(s.autoRoles, s.mode === "custom" ? s.manual : {});
}

export function styleFor(s: BrandSettings, type: DocType): DocumentStyleId {
  if (s.sameStyleForBoth) return s.quoteStyle;
  return type === "devis" ? s.quoteStyle : s.invoiceStyle;
}

export function themeFor(s: BrandSettings, type: DocType): DocumentTheme {
  return buildTheme(styleFor(s, type), activePalette(s));
}

export function hasManualChanges(s: BrandSettings): boolean {
  return Object.values(s.manual).some(Boolean);
}

/** Proposition issue d'une analyse, non appliquée tant que l'utilisateur ne valide pas. */
export interface BrandProposal {
  analysis: ColorAnalysis | null;
  variant: number;
  palette: BrandPalette;
}

export function proposeFromAnalysis(analysis: ColorAnalysis | null, variant = 0): BrandProposal {
  const roles = pickRoles(analysis, variant);
  return { analysis, variant, palette: buildPalette(roles) };
}

/** Nombre de variantes réellement distinctes disponibles pour « Régénérer ». */
export function variantCount(analysis: ColorAnalysis | null): number {
  if (!analysis) return 1;
  const n = analysis.colors.filter((c) => c.C >= 0.035 && c.L < 0.97).length;
  return Math.max(1, n === 0 ? 3 : n);
}

/**
 * Applique une proposition et un style. Les couleurs manuelles sont conservées
 * (le mode personnalisé reste prioritaire) : l'écrasement passe par resetToAuto,
 * qui exige une confirmation dans l'interface.
 */
export function applyProposal(
  s: BrandSettings,
  proposal: BrandProposal,
  style: DocumentStyleId,
  target: "both" | DocType,
): BrandSettings {
  const next: BrandSettings = {
    ...s,
    analysis: proposal.analysis,
    variant: proposal.variant,
    autoRoles: { primary: proposal.palette.primary, secondary: proposal.palette.secondary, accent: proposal.palette.accent },
  };
  if (target === "both") return { ...next, sameStyleForBoth: true, quoteStyle: style, invoiceStyle: style };
  // Passage en designs distincts : l'autre type garde le style qu'il affichait jusque-là.
  const currentInvoice = s.sameStyleForBoth ? s.quoteStyle : s.invoiceStyle;
  return {
    ...next,
    sameStyleForBoth: false,
    quoteStyle: target === "devis" ? style : s.quoteStyle,
    invoiceStyle: target === "facture" ? style : currentInvoice,
  };
}

export function setManualColor(s: BrandSettings, key: keyof ManualColors, value: string | undefined): BrandSettings {
  const manual = { ...s.manual };
  if (value) manual[key] = normalizeHex(value);
  else delete manual[key];
  return { ...s, mode: "custom", manual };
}

export function resetToAuto(s: BrandSettings): BrandSettings {
  return { ...s, mode: "auto", manual: {} };
}

/** Validation défensive des préférences (données venant du stockage). */
export function parseBrandSettings(raw: unknown): BrandSettings {
  const d = defaultBrandSettings();
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Partial<BrandSettings>;
  const styles: DocumentStyleId[] = ["classique", "moderne", "elegant"];
  const safeHex = (v: unknown, fb: string) => {
    try {
      return typeof v === "string" ? normalizeHex(v) : fb;
    } catch {
      return fb;
    }
  };
  const manual: ManualColors = {};
  for (const k of ["primary", "secondary", "accent", "total", "background"] as const) {
    const v = r.manual?.[k];
    if (typeof v === "string") {
      try {
        manual[k] = normalizeHex(v);
      } catch {
        /* ignorée */
      }
    }
  }
  return {
    version: 1,
    analysis: r.analysis && Array.isArray(r.analysis.colors) ? r.analysis : null,
    variant: Number.isInteger(r.variant) && (r.variant as number) >= 0 ? (r.variant as number) : 0,
    autoRoles: {
      primary: safeHex(r.autoRoles?.primary, d.autoRoles.primary),
      secondary: safeHex(r.autoRoles?.secondary, d.autoRoles.secondary),
      accent: safeHex(r.autoRoles?.accent, d.autoRoles.accent),
    },
    mode: r.mode === "custom" ? "custom" : "auto",
    manual,
    sameStyleForBoth: r.sameStyleForBoth !== false,
    quoteStyle: styles.includes(r.quoteStyle as DocumentStyleId) ? (r.quoteStyle as DocumentStyleId) : "classique",
    invoiceStyle: styles.includes(r.invoiceStyle as DocumentStyleId) ? (r.invoiceStyle as DocumentStyleId) : "classique",
  };
}
