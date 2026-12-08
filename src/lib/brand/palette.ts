/**
 * Génération d'une palette harmonieuse et lisible à partir des couleurs du logo.
 * Les couleurs du logo ne sont pas recopiées telles quelles : elles sont
 * réordonnées par rôle, harmonisées (OKLCH) et ajustées pour le contraste.
 */
import {
  bestTextOn,
  contrastRatio,
  deltaEHex,
  ensureContrast,
  hexToOklch,
  mix,
  normalizeHex,
  oklchToHex,
  relativeLuminance,
  tint,
} from "./color";
import { FALLBACK_ROLES } from "./defaults";
import type { BrandPalette, ColorAnalysis, ContrastCheck, ExtractedColor, ManualColors, RoleColors } from "./types";

export const MIN_TEXT_CONTRAST = 4.5;
export const MIN_BODY_CONTRAST = 7;

const hueDistance = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/** Couleur chromatique « exploitable » : ni quasi blanche, ni quasi grise. */
const isUsableChromatic = (c: ExtractedColor) => c.C >= 0.035 && c.L < 0.97;

/**
 * Attribue les rôles primaire / secondaire / accent.
 * `variant` fait tourner la couleur primaire parmi les candidates (« Régénérer »).
 */
export function pickRoles(analysis: ColorAnalysis | null, variant = 0): RoleColors {
  if (!analysis || analysis.colors.length === 0) return { ...FALLBACK_ROLES };

  const chromatic = analysis.colors
    .filter(isUsableChromatic)
    // Score : surface occupée, légèrement favorisée par la saturation.
    .map((c) => ({ c, score: c.share * (0.55 + Math.min(c.C, 0.25) * 1.8) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.c);

  const achromatic = analysis.colors.filter((c) => !isUsableChromatic(c) && c.L < 0.9).sort((a, b) => a.L - b.L);
  // Un fond uni sombre (ex. logo or sur fond nuit) fait partie de l'identité : candidat secondaire.
  if (analysis.background === "solid" && analysis.backgroundHex) {
    const bgLch = hexToOklch(analysis.backgroundHex);
    if (bgLch.L < 0.45) achromatic.unshift({ hex: analysis.backgroundHex, share: 0, ...bgLch });
  }

  // --- Logo monochrome / niveaux de gris : thème neutre sobre.
  if (chromatic.length === 0) {
    const base = achromatic[0]?.hex ?? "#1f2937";
    const lch = hexToOklch(base);
    // Teinte indéfinie pour un gris pur : on utilise un ardoise froid discret.
    const hue = lch.C < 0.012 ? 260 : lch.h;
    const chroma = lch.C < 0.012 ? 0.012 : Math.min(lch.C, 0.02);
    const primary = oklchToHex({ L: Math.min(lch.L, 0.3), C: chroma, h: hue });
    const neutralSteps = [0.45, 0.55, 0.38];
    const L2 = neutralSteps[variant % neutralSteps.length];
    return {
      primary,
      secondary: oklchToHex({ L: L2, C: chroma, h: hue }),
      accent: oklchToHex({ L: 0.62, C: chroma * 1.5, h: hue }),
    };
  }

  const primaryC = chromatic[variant % chromatic.length];
  const others = chromatic.filter((c) => c !== primaryC);

  // Secondaire : couleur du logo distincte de la primaire, sinon dérivée harmonieuse.
  const secondaryC =
    others.find((c) => hueDistance(c.h, primaryC.h) > 25 || Math.abs(c.L - primaryC.L) > 0.18) ?? null;
  const secondary = secondaryC
    ? secondaryC.hex
    : achromatic[0] && achromatic[0].L < 0.45
      ? achromatic[0].hex
      : oklchToHex({ L: Math.max(0.28, primaryC.L - 0.2), C: primaryC.C * 0.7, h: primaryC.h });

  // Accent : la plus saturée des restantes, distincte des deux autres.
  const accentC = [...others]
    .filter((c) => c !== secondaryC)
    .sort((a, b) => b.C - a.C)
    .find((c) => deltaEHex(c.hex, primaryC.hex) > 0.08 && deltaEHex(c.hex, secondary) > 0.08);
  const accent = accentC
    ? accentC.hex
    : oklchToHex({ L: Math.min(0.78, primaryC.L + 0.18), C: Math.min(0.2, primaryC.C * 1.1), h: (primaryC.h + 30) % 360 });

  return { primary: normalizeHex(primaryC.hex), secondary: normalizeHex(secondary), accent: normalizeHex(accent) };
}

/** Rend une couleur apte à porter un texte (blanc ou foncé) avec un contraste ≥ 4.5. */
function makeFill(color: string): { fill: string; on: string } {
  const on = bestTextOn(color);
  if (contrastRatio(on, color) >= MIN_TEXT_CONTRAST) return { fill: color, on };
  // Couleur intermédiaire : on assombrit pour garder un texte blanc.
  const fill = ensureContrast(color, "#ffffff", MIN_TEXT_CONTRAST);
  return { fill, on: "#ffffff" };
}

export function deepenIfPale(hex: string): string {
  const c = hexToOklch(hex);
  if (c.L <= 0.82 || c.C < 0.02) return normalizeHex(hex);
  return oklchToHex({ L: 0.55, C: Math.min(Math.max(c.C * 1.8, 0.07), 0.15), h: c.h });
}

export function buildPalette(roles: RoleColors, manual: ManualColors = {}): BrandPalette {
  const primary = normalizeHex(manual.primary ?? roles.primary);
  const secondary = normalizeHex(manual.secondary ?? roles.secondary);
  const accent = normalizeHex(manual.accent ?? roles.accent);
  const background = normalizeHex(manual.background ?? "#ffffff");
  const bgIsLight = relativeLuminance(background) > 0.4;

  const pLch = hexToOklch(primary);
  const neutralDark = oklchToHex({ L: 0.24, C: Math.min(pLch.C, 0.025), h: pLch.h });
  const text = ensureContrast(bgIsLight ? neutralDark : "#f9fafb", background, MIN_BODY_CONTRAST);
  const textMuted = ensureContrast(mix(text, background, 0.42), background, MIN_TEXT_CONTRAST);

  // Logo très clair (pastel) : on génère une nuance plus soutenue de la même teinte pour
  // les aplats, sinon en-têtes et total paraissent délavés. Un choix manuel est respecté.
  const fillSource = manual.primary ? primary : deepenIfPale(primary);
  const { fill: primaryFill, on: onPrimary } = makeFill(fillSource);
  const totalSource = normalizeHex(manual.total ?? primaryFill);
  const { fill: totalBg, on: totalText } = makeFill(totalSource);

  const boxBg = bgIsLight ? mix(tint(primary, 0.975, 0.018), background, 0.3) : mix(background, primary, 0.12);
  const boxBorder = bgIsLight ? tint(primary, 0.88, 0.04) : mix(background, primary, 0.35);
  const border = normalizeHex(manual.border ?? (bgIsLight ? tint(primary, 0.9, 0.015) : mix(background, text, 0.3)));
  const tableHeaderBg = manual.table ? normalizeHex(manual.table) : primaryFill;
  const tableHeaderText = bestTextOn(tableHeaderBg);
  const primaryText = ensureContrast(manual.title ?? primary, background, MIN_TEXT_CONTRAST);

  return {
    primary,
    secondary,
    accent,
    primaryFill,
    onPrimary,
    primaryText,
    secondaryText: ensureContrast(secondary, background, MIN_TEXT_CONTRAST),
    accentText: ensureContrast(accent, background, MIN_TEXT_CONTRAST),
    tableHeaderBg,
    tableHeaderText,
    boxBg,
    boxBorder,
    totalBg,
    totalText,
    text,
    textMuted,
    border,
    background,
  };
}

/** Vérifie toutes les paires texte/fond utilisées par les documents. */
export function checkPaletteContrast(p: BrandPalette): ContrastCheck[] {
  const pairs: [string, string, string, number][] = [
    ["Texte principal", p.text, p.background, MIN_BODY_CONTRAST],
    ["Texte secondaire", p.textMuted, p.background, MIN_TEXT_CONTRAST],
    ["Texte dans les encadrés", p.text, p.boxBg, MIN_TEXT_CONTRAST],
    ["Titre (couleur primaire)", p.primaryText, p.background, MIN_TEXT_CONTRAST],
    ["Libellés (secondaire)", p.secondaryText, p.background, MIN_TEXT_CONTRAST],
    ["Libellés (accent)", p.accentText, p.background, MIN_TEXT_CONTRAST],
    ["En-tête de tableau", p.tableHeaderText, p.tableHeaderBg, MIN_TEXT_CONTRAST],
    ["Bandeau primaire", p.onPrimary, p.primaryFill, MIN_TEXT_CONTRAST],
    ["Bloc total", p.totalText, p.totalBg, MIN_TEXT_CONTRAST],
  ];
  return pairs.map(([label, fg, bg, min]) => {
    const ratio = Math.round(contrastRatio(fg, bg) * 100) / 100;
    return { label, fg, bg, ratio, min, ok: ratio >= min };
  });
}

/** Avertissements pour les choix manuels (le système corrige, mais on informe). */
export function manualWarnings(roles: RoleColors, manual: ManualColors): string[] {
  const warnings: string[] = [];
  if (manual.background && relativeLuminance(normalizeHex(manual.background)) < 0.6) {
    warnings.push("Fond foncé : déconseillé pour l'impression et consomme beaucoup d'encre.");
  }
  const p = buildPalette(roles, manual);
  if (manual.primary && p.primaryFill !== p.primary) {
    warnings.push("La couleur primaire a été légèrement assombrie dans les aplats pour garder un texte lisible.");
  }
  if (manual.total && p.totalBg !== normalizeHex(manual.total)) {
    warnings.push("La couleur du total a été ajustée pour que le montant reste lisible.");
  }
  return warnings;
}
