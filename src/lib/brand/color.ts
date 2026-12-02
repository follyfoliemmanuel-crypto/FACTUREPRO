/**
 * Conversions de couleurs et mesures perceptuelles.
 * Module pur (aucune dépendance navigateur) : utilisable côté client, serveur et tests.
 *
 * Espaces utilisés :
 *  - sRGB 0-255 pour l'entrée/sortie (HEX).
 *  - OKLab / OKLCH pour le regroupement et l'harmonisation (perceptuellement uniforme).
 *  - Luminance relative WCAG pour le contraste.
 */

export type RGB = { r: number; g: number; b: number };
export type OKLab = { L: number; a: number; b: number };
export type OKLCH = { L: number; C: number; h: number };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function isHex(value: string): boolean {
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
}

export function normalizeHex(value: string): string {
  let v = value.trim().toLowerCase();
  if (!v.startsWith("#")) v = `#${v}`;
  if (!isHex(v)) throw new Error(`Code couleur invalide : ${value}`);
  if (v.length === 4) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return v;
}

export function hexToRgb(hex: string): RGB {
  const h = normalizeHex(hex).slice(1);
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const to = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgb(v: number): number {
  const c = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return c * 255;
}

export function rgbToOklab({ r, g, b }: RGB): OKLab {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** Retourne la couleur sRGB et indique si elle était hors gamut (avant écrêtage). */
export function oklabToRgb({ L, a, b }: OKLab): RGB & { inGamut: boolean } {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  const eps = 1e-4;
  const inGamut = [lr, lg, lb].every((v) => v >= -eps && v <= 1 + eps);
  return {
    r: clamp(linearToSrgb(clamp(lr, 0, 1)), 0, 255),
    g: clamp(linearToSrgb(clamp(lg, 0, 1)), 0, 255),
    b: clamp(linearToSrgb(clamp(lb, 0, 1)), 0, 255),
    inGamut,
  };
}

export function oklabToOklch({ L, a, b }: OKLab): OKLCH {
  const C = Math.sqrt(a * a + b * b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { L, C, h };
}

export function oklchToOklab({ L, C, h }: OKLCH): OKLab {
  const rad = (h * Math.PI) / 180;
  return { L, a: C * Math.cos(rad), b: C * Math.sin(rad) };
}

export function hexToOklch(hex: string): OKLCH {
  return oklabToOklch(rgbToOklab(hexToRgb(hex)));
}

/**
 * Convertit OKLCH -> HEX en réduisant la chroma si la couleur sort du gamut sRGB
 * (préserve la teinte et la luminosité, évite les couleurs « cassées »).
 */
export function oklchToHex(lch: OKLCH): string {
  const L = clamp(lch.L, 0, 1);
  let C = Math.max(0, lch.C);
  let rgb = oklabToRgb(oklchToOklab({ L, C, h: lch.h }));
  let guard = 0;
  while (!rgb.inGamut && C > 0.0005 && guard < 40) {
    C *= 0.9;
    rgb = oklabToRgb(oklchToOklab({ L, C, h: lch.h }));
    guard++;
  }
  return rgbToHex(rgb);
}

/** Distance perceptuelle (ΔE OKLab, ~0.02 = juste perceptible, ~0.1 = nettement différent). */
export function deltaE(a: OKLab, b: OKLab): number {
  return Math.sqrt((a.L - b.L) ** 2 + (a.a - b.a) ** 2 + (a.b - b.b) ** 2);
}

export function deltaEHex(a: string, b: string): number {
  return deltaE(rgbToOklab(hexToRgb(a)), rgbToOklab(hexToRgb(b)));
}

/** Luminance relative WCAG 2.x. */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

/** Ratio de contraste WCAG (1 à 21). */
export function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

/** Choisit blanc ou presque-noir selon le meilleur contraste sur un fond donné. */
export function bestTextOn(bg: string, dark = "#111827", light = "#ffffff"): string {
  return contrastRatio(light, bg) >= contrastRatio(dark, bg) ? light : dark;
}

/**
 * Ajuste la luminosité (OKLCH) de `fg` jusqu'à atteindre `minRatio` contre `bg`.
 * La teinte est conservée : la couleur reste reconnaissable comme celle de la marque.
 */
export function ensureContrast(fg: string, bg: string, minRatio: number): string {
  if (contrastRatio(fg, bg) >= minRatio) return normalizeHex(fg);
  const base = hexToOklch(fg);
  const bgIsLight = relativeLuminance(bg) > 0.18;
  const direction = bgIsLight ? -1 : 1;
  for (let step = 1; step <= 100; step++) {
    const L = clamp(base.L + direction * step * 0.01, 0, 1);
    const candidate = oklchToHex({ ...base, L });
    if (contrastRatio(candidate, bg) >= minRatio) return candidate;
    if (L === 0 || L === 1) break;
  }
  return bestTextOn(bg);
}

/** Mélange deux couleurs dans OKLab (t = 0 → a, t = 1 → b). */
export function mix(a: string, b: string, t: number): string {
  const A = rgbToOklab(hexToRgb(a));
  const B = rgbToOklab(hexToRgb(b));
  return rgbToHex(
    oklabToRgb({ L: A.L + (B.L - A.L) * t, a: A.a + (B.a - A.a) * t, b: A.b + (B.b - A.b) * t }),
  );
}

/** Variante très claire d'une couleur (fonds d'encadrés), teinte conservée. */
export function tint(hex: string, lightness: number, maxChroma: number): string {
  const c = hexToOklch(hex);
  return oklchToHex({ L: lightness, C: Math.min(c.C, maxChroma), h: c.h });
}

export function isNearWhite(lch: OKLCH): boolean {
  return lch.L > 0.94 && lch.C < 0.03;
}

export function isAchromatic(lch: OKLCH): boolean {
  return lch.C < 0.035;
}
