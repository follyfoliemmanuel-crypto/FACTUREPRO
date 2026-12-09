"use client";
import * as React from "react";
import type { DocumentPdfProps } from "./document-pdf";
import { renderDocumentPdf } from "./render-client";

export type PdfStatus = "idle" | "rendering" | "ready" | "error";

interface RenderResult {
  /** Props pour lesquelles ce résultat a été produit (comparaison par référence). */
  for: DocumentPdfProps | null;
  blob: Blob | null;
  error: string | null;
}

/**
 * Regénère le PDF quand les données changent (anti-rebond).
 * Les props doivent être mémoïsées par l'appelant.
 * Le statut est DÉRIVÉ (pas de setState synchrone dans l'effet : compatible
 * avec la règle react-hooks/set-state-in-effect de Next.js 16).
 */
export function usePdfBlob(props: DocumentPdfProps | null, delay = 350, enabled = true) {
  const [result, setResult] = React.useState<RenderResult>({ for: null, blob: null, error: null });

  React.useEffect(() => {
    if (!props || !enabled) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const blob = await renderDocumentPdf(props);
        if (!cancelled) setResult({ for: props, blob, error: null });
      } catch (e) {
        console.error(e);
        if (!cancelled) {
          setResult((r) => ({ ...r, for: props, error: "Le PDF n'a pas pu être généré. Vérifiez le logo et réessayez." }));
        }
      }
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [props, delay, enabled]);

  const status: PdfStatus =
    !props || !enabled ? "idle" : result.for !== props ? "rendering" : result.error ? "error" : "ready";

  /** Génère immédiatement (ex. au clic sur « Télécharger ») si l'aperçu n'est pas à jour. */
  const getFreshBlob = React.useCallback(async () => {
    if (!props) throw new Error("Document incomplet");
    if (result.for === props && result.blob && !result.error) return result.blob;
    return renderDocumentPdf(props);
  }, [props, result]);

  return { blob: result.blob, status, error: status === "error" ? result.error : null, getFreshBlob };
}
