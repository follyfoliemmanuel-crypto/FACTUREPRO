"use client";
/**
 * Génération du PDF dans le navigateur. @react-pdf/renderer est chargé à la
 * demande (code splitting) : il ne pèse pas sur le premier affichage, ce qui
 * compte avec une connexion mobile limitée.
 */
import type { DocumentPdfProps } from "./document-pdf";

let configured = false;
let queue: Promise<unknown> = Promise.resolve();
const logoDataCache = new Map<string, string | null>();

async function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Conversion du logo impossible."));
    };
    reader.onerror = () => reject(new Error("Lecture du logo impossible."));
    reader.readAsDataURL(blob);
  });
}

/** @react-pdf rend PNG/JPEG/SVG, pas WebP : convertir WebP -> PNG et embarquer en data URI. */
async function normalizeLogoForPdf(url: string): Promise<string | null> {
  if (url.startsWith("data:")) return url;
  if (logoDataCache.has(url)) return logoDataCache.get(url) ?? null;
  try {
    const response = await fetch(url, { credentials: "include" });
    if (!response.ok) return null;
    const blob = await response.blob();
    const type = (response.headers.get("Content-Type") || blob.type || "").toLowerCase();
    const path = url.split("?")[0].toLowerCase();
    const isWebp = type.includes("webp") || blob.type.toLowerCase().includes("webp") || path.endsWith(".webp");
    let result: string | null = null;
    if (!isWebp) {
      result = await blobToDataUri(blob);
    } else {
      const objectUrl = URL.createObjectURL(blob);
      try {
        const img = new Image();
        img.decoding = "async";
        img.src = objectUrl;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Logo WebP illisible."));
        });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, img.naturalWidth || 1);
        canvas.height = Math.max(1, img.naturalHeight || 1);
        const ctx = canvas.getContext("2d", { willReadFrequently: false });
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          result = canvas.toDataURL("image/png");
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }
    if (logoDataCache.size >= 5) logoDataCache.clear();
    logoDataCache.set(url, result);
    return result;
  } catch (err) {
    console.warn("[pdf] logo ignoré :", err);
    return null;
  }
}

async function renderNow(props: DocumentPdfProps): Promise<Blob> {
  const [{ pdf, Font }, { DocumentPdf }] = await Promise.all([import("@react-pdf/renderer"), import("./document-pdf")]);
  if (!configured) {
    // Pas de césure des mots normaux (mots français intacts) ; on brise seulement les chaînes très longues.
    Font.registerHyphenationCallback((word) => {
      if (word.length <= 32) return [word];
      return word.match(/.{1,24}/g) ?? [word];
    });
    configured = true;
  }
  let renderProps = props;
  if (props.company.logoUrl) {
    const logoUrl = await normalizeLogoForPdf(props.company.logoUrl);
    renderProps = { ...props, company: { ...props.company, logoUrl } };
  }
  return pdf(<DocumentPdf {...renderProps} />).toBlob();
}

/** Les rendus sont sérialisés : évite les conflits internes de react-pdf. */
export function renderDocumentPdf(props: DocumentPdfProps): Promise<Blob> {
  const job = queue.then(() => renderNow(props));
  queue = job.catch(() => undefined);
  return job;
}
