/**
 * Extraction des couleurs dominantes d'un logo.
 *
 * Algorithme :
 *  1. Échantillonnage des pixels (plafonné), pixels transparents ignorés.
 *  2. Détection du fond par analyse de la bordure (transparent, blanc ou uni).
 *  3. Pondération : les pixels du fond et les blancs quasi purs sont fortement minorés.
 *  4. K-means++ pondéré dans l'espace OKLab (perceptuel), graine déterministe.
 *  5. Fusion des groupes trop proches (ΔE) et suppression des couleurs parasites.
 *
 * Module pur : reçoit des pixels RGBA bruts (canvas côté navigateur, sharp en test).
 */
import { deltaE, oklabToOklch, oklabToRgb, rgbToHex, rgbToOklab, type OKLab } from "./color";
import type { BackgroundKind, ColorAnalysis, ExtractedColor } from "./types";

export interface PixelInput {
  data: ArrayLike<number>;
  width: number;
  height: number;
  /** 4 = RGBA (par défaut), 3 = RGB */
  channels?: 3 | 4;
}

export interface ExtractOptions {
  k?: number;
  maxSamples?: number;
  seed?: number;
}

interface Sample {
  lab: OKLab;
  w: number;
}

const ALPHA_MIN = 128;
const BG_DELTA = 0.07;
const MERGE_DELTA = 0.065;
const MIN_SHARE = 0.015;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function readPixel(input: PixelInput, x: number, y: number) {
  const ch = input.channels ?? 4;
  const i = (y * input.width + x) * ch;
  const d = input.data;
  return { r: d[i], g: d[i + 1], b: d[i + 2], a: ch === 4 ? d[i + 3] : 255 };
}

function detectBackground(input: PixelInput): { kind: BackgroundKind; lab: OKLab | null } {
  const { width, height } = input;
  const border: OKLab[] = [];
  let transparent = 0;
  let total = 0;
  const step = Math.max(1, Math.floor(Math.max(width, height) / 200));
  const visit = (x: number, y: number) => {
    const p = readPixel(input, x, y);
    total++;
    if (p.a < ALPHA_MIN) transparent++;
    else border.push(rgbToOklab(p));
  };
  for (let x = 0; x < width; x += step) {
    visit(x, 0);
    visit(x, height - 1);
  }
  for (let y = 0; y < height; y += step) {
    visit(0, y);
    visit(width - 1, y);
  }
  if (total === 0) return { kind: "none", lab: null };
  if (transparent / total > 0.3) return { kind: "transparent", lab: null };
  if (border.length === 0) return { kind: "none", lab: null };

  // Couleur de bordure la plus fréquente (quantification grossière).
  const buckets = new Map<string, { lab: OKLab; n: number }>();
  for (const lab of border) {
    const key = `${Math.round(lab.L * 20)}|${Math.round(lab.a * 20)}|${Math.round(lab.b * 20)}`;
    const e = buckets.get(key);
    if (e) e.n++;
    else buckets.set(key, { lab, n: 1 });
  }
  const top = [...buckets.values()].sort((a, b) => b.n - a.n)[0];
  const close = border.filter((l) => deltaE(l, top.lab) < BG_DELTA);
  if (close.length / border.length < 0.6) return { kind: "none", lab: null };
  const mean = close.reduce(
    (acc, l) => ({ L: acc.L + l.L / close.length, a: acc.a + l.a / close.length, b: acc.b + l.b / close.length }),
    { L: 0, a: 0, b: 0 },
  );
  const lch = oklabToOklch(mean);
  const kind: BackgroundKind = lch.L > 0.93 && lch.C < 0.03 ? "white" : "solid";
  return { kind, lab: mean };
}

function kmeans(samples: Sample[], k: number, rand: () => number, iterations = 25) {
  const n = samples.length;
  k = Math.min(k, n);
  const centers: OKLab[] = [];
  // k-means++ pondéré
  let pick = rand() * samples.reduce((s, p) => s + p.w, 0);
  for (const s of samples) {
    pick -= s.w;
    if (pick <= 0) {
      centers.push({ ...s.lab });
      break;
    }
  }
  if (centers.length === 0) centers.push({ ...samples[0].lab });
  const dist = new Float64Array(n).fill(Infinity);
  while (centers.length < k) {
    const c = centers[centers.length - 1];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const d = deltaE(samples[i].lab, c);
      if (d * d < dist[i]) dist[i] = d * d;
      sum += dist[i] * samples[i].w;
    }
    if (sum === 0) break;
    let r = rand() * sum;
    let chosen = n - 1;
    for (let i = 0; i < n; i++) {
      r -= dist[i] * samples[i].w;
      if (r <= 0) {
        chosen = i;
        break;
      }
    }
    centers.push({ ...samples[chosen].lab });
  }

  const assign = new Int32Array(n);
  const weights = new Float64Array(centers.length);
  for (let it = 0; it < iterations; it++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = deltaE(samples[i].lab, centers[c]);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      if (assign[i] !== best) {
        assign[i] = best;
        moved = true;
      }
    }
    const acc = centers.map(() => ({ L: 0, a: 0, b: 0, w: 0 }));
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const a = acc[assign[i]];
      a.L += s.lab.L * s.w;
      a.a += s.lab.a * s.w;
      a.b += s.lab.b * s.w;
      a.w += s.w;
    }
    acc.forEach((a, c) => {
      weights[c] = a.w;
      if (a.w > 0) centers[c] = { L: a.L / a.w, a: a.a / a.w, b: a.b / a.w };
    });
    if (!moved && it > 0) break;
  }
  return centers.map((lab, c) => ({ lab, w: weights[c] })).filter((c) => c.w > 0);
}

function mergeClose(clusters: { lab: OKLab; w: number }[]) {
  const list = [...clusters].sort((a, b) => b.w - a.w);
  const out: { lab: OKLab; w: number }[] = [];
  for (const c of list) {
    const target = out.find((o) => deltaE(o.lab, c.lab) < MERGE_DELTA);
    if (target) {
      const w = target.w + c.w;
      target.lab = {
        L: (target.lab.L * target.w + c.lab.L * c.w) / w,
        a: (target.lab.a * target.w + c.lab.a * c.w) / w,
        b: (target.lab.b * target.w + c.lab.b * c.w) / w,
      };
      target.w = w;
    } else out.push({ ...c });
  }
  return out.sort((a, b) => b.w - a.w);
}

export function analyzePixels(input: PixelInput, options: ExtractOptions = {}): ColorAnalysis {
  const { k = 8, maxSamples = 24000, seed = 42 } = options;
  const { width, height } = input;
  const totalPixels = width * height;
  if (!totalPixels) throw new Error("Image vide");

  const bg = detectBackground(input);
  const stride = Math.max(1, Math.floor(Math.sqrt(totalPixels / maxSamples)));

  const samples: Sample[] = [];
  let transparent = 0;
  let visited = 0;
  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      visited++;
      const p = readPixel(input, x, y);
      if (p.a < ALPHA_MIN) {
        transparent++;
        continue;
      }
      const lab = rgbToOklab(p);
      const lch = oklabToOklch(lab);
      let w = 1;
      if (bg.lab && deltaE(lab, bg.lab) < BG_DELTA) w = 0.01;
      else if (lch.L > 0.95 && lch.C < 0.025) w = 0.08;
      samples.push({ lab, w });
    }
  }

  const transparentRatio = visited ? transparent / visited : 0;
  const empty: ColorAnalysis = {
    colors: [],
    background: bg.kind,
    backgroundHex: bg.lab ? rgbToHex(oklabToRgb(bg.lab)) : null,
    isMonochrome: true,
    sampledPixels: samples.length,
    transparentRatio,
  };
  if (samples.length === 0) return empty;

  // Si le logo est presque entièrement « fond », on analyse tout sans pondération.
  const meaningful = samples.reduce((s, p) => s + (p.w >= 1 ? 1 : 0), 0);
  if (meaningful / samples.length < 0.005) samples.forEach((s) => (s.w = 1));

  const rand = mulberry32(seed);
  const merged = mergeClose(kmeans(samples, k, rand));

  // Exclure le cluster de fond résiduel et normaliser les parts.
  const isBgCluster = (lab: OKLab) => !!bg.lab && deltaE(lab, bg.lab) < BG_DELTA;
  const kept = merged.filter((c) => !isBgCluster(c.lab) || merged.length === 1);
  const totalW = kept.reduce((s, c) => s + c.w, 0) || 1;

  const colors: ExtractedColor[] = kept
    .map((c) => {
      const lch = oklabToOklch(c.lab);
      return { hex: rgbToHex(oklabToRgb(c.lab)), share: c.w / totalW, L: lch.L, C: lch.C, h: lch.h };
    })
    .filter((c) => c.share >= MIN_SHARE || (c.C > 0.12 && c.share >= 0.005))
    .slice(0, 6);

  const sum = colors.reduce((s, c) => s + c.share, 0) || 1;
  colors.forEach((c) => (c.share = Math.round((c.share / sum) * 1000) / 1000));

  const isMonochrome = !colors.some((c) => c.C >= 0.035 && c.share >= 0.03);
  return { ...empty, colors, isMonochrome };
}
