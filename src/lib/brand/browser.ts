"use client";
/**
 * Analyse d'un logo dans le navigateur (canvas) pour Smart Brand Design.
 *
 * Source privilégiée : l'image servie par Cloudinary (variante PNG utilisée dans
 * le PDF) — l'analyse porte donc exactement sur le logo qui apparaîtra dans les
 * documents. Repli : le fichier local, si le navigateur bloque la lecture
 * inter-domaines (CORS) de l'image distante.
 */
import { analyzePixels } from "./extract";
import type { ColorAnalysis } from "./types";

export const LOGO_ACCEPTED = ["image/png", "image/jpeg", "image/webp"] as const;
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const ANALYSIS_MAX_SIDE = 160;

export class LogoError extends Error {}

/** Contrôle rapide côté navigateur (confort) ; le serveur revérifie le contenu réel. */
export function validateLogoFile(file: File): void {
  if (!LOGO_ACCEPTED.includes(file.type as (typeof LOGO_ACCEPTED)[number])) {
    throw new LogoError("Format non pris en charge. Utilisez PNG, JPG ou WebP.");
  }
  if (file.size > LOGO_MAX_BYTES) throw new LogoError("Logo trop lourd (2 Mo maximum).");
}

function loadImage(src: string, crossOrigin: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new LogoError("Image illisible."));
    img.src = src;
  });
}

function analyzeImage(img: HTMLImageElement): ColorAnalysis {
  const scale = Math.min(1, ANALYSIS_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new LogoError("Analyse d'image indisponible sur ce navigateur.");
  ctx.drawImage(img, 0, 0, w, h);
  // getImageData lève une SecurityError si l'image distante n'autorise pas le CORS.
  const data = ctx.getImageData(0, 0, w, h).data;
  return analyzePixels({ data, width: w, height: h, channels: 4 });
}

export async function analyzeLogoUrl(url: string): Promise<ColorAnalysis> {
  return analyzeImage(await loadImage(url, true));
}

export async function analyzeLogoFile(file: File): Promise<ColorAnalysis> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return analyzeImage(await loadImage(objectUrl, false));
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Analyse depuis Cloudinary, avec repli sur le fichier local. */
export async function analyzeUploadedLogo(url: string, file: File): Promise<{ analysis: ColorAnalysis | null; source: "cloudinary" | "file" | "none" }> {
  try {
    return { analysis: await analyzeLogoUrl(url), source: "cloudinary" };
  } catch {
    try {
      return { analysis: await analyzeLogoFile(file), source: "file" };
    } catch {
      return { analysis: null, source: "none" };
    }
  }
}
