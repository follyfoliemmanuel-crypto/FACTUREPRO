"use client";
/**
 * Génération du PDF dans le navigateur. @react-pdf/renderer est chargé à la
 * demande (code splitting) : il ne pèse pas sur le premier affichage, ce qui
 * compte avec une connexion mobile limitée.
 */
import type { DocumentPdfProps } from "./document-pdf";

let configured = false;
let queue: Promise<unknown> = Promise.resolve();

/** @react-pdf rend PNG/JPEG/SVG, pas WebP : convertir WebP -> PNG sans dépendance ajoutée. */
async function normalizeLogoForPdf(url: string): Promise<string> {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) throw new Error("Logo indisponible pour le PDF.");
  const blob = await response.blob();
  const type = (response.headers.get("Content-Type") || blob.type || "").toLowerCase();
  const path = url.split("?")[0].toLowerCase();
  const isWebp = type.includes("webp") || blob.type.toLowerCase().includes("webp") || path.endsWith(".webp");
  if (!isWebp) return url;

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
    if (!ctx) throw new Error("Conversion du logo indisponible.");
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(objectUrl);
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
