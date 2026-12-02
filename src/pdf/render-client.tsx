"use client";
/**
 * Génération du PDF dans le navigateur. @react-pdf/renderer est chargé à la
 * demande (code splitting) : il ne pèse pas sur le premier affichage, ce qui
 * compte avec une connexion mobile limitée.
 */
import type { DocumentPdfProps } from "./document-pdf";

let configured = false;
let queue: Promise<unknown> = Promise.resolve();

async function renderNow(props: DocumentPdfProps): Promise<Blob> {
  const [{ pdf, Font }, { DocumentPdf }] = await Promise.all([import("@react-pdf/renderer"), import("./document-pdf")]);
  if (!configured) {
    // Pas de césure automatique (règles anglaises par défaut) : mots français intacts.
    Font.registerHyphenationCallback((word) => [word]);
    configured = true;
  }
  return pdf(<DocumentPdf {...props} />).toBlob();
}

/** Les rendus sont sérialisés : évite les conflits internes de react-pdf. */
export function renderDocumentPdf(props: DocumentPdfProps): Promise<Blob> {
  const job = queue.then(() => renderNow(props));
  queue = job.catch(() => undefined);
  return job;
}
