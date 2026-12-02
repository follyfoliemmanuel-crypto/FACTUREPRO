"use client";
/**
 * Affiche un PDF (Blob) page par page dans des <canvas>, via pdf.js.
 * Pourquoi pas un <iframe> : Chrome sur Android n'affiche pas les PDF intégrés.
 * L'aperçu montre donc le fichier PDF réel, identique au téléchargement.
 */
import * as React from "react";
import { cn } from "@/lib/utils";

type PdfJs = typeof import("pdfjs-dist");
let pdfjsPromise: Promise<PdfJs> | null = null;

function loadPdfJs(): Promise<PdfJs> {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((mod) => {
      const pdfjs = ((mod as unknown as { default?: PdfJs }).default ?? mod) as PdfJs;
      // Worker copié dans public/ par scripts/copy-pdf-worker.mjs (postinstall) :
      // fonctionne avec Turbopack (Next 16) sans configuration de bundler.
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

interface PdfCanvasProps {
  blob: Blob | null;
  className?: string;
  /** Limite le nombre de pages affichées (miniatures). */
  maxPages?: number;
  pageClassName?: string;
  onRendered?: (pages: number) => void;
}

export function PdfCanvas({ blob, className, maxPages, pageClassName, onRendered }: PdfCanvasProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(0);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!blob || !el || width < 40) return;
    let cancelled = false;
    const tasks: { cancel: () => void }[] = [];

    (async () => {
      try {
        const pdfjs = await loadPdfJs();
        const data = new Uint8Array(await blob.arrayBuffer());
        // isEvalSupported:false — durcissement (PDF générés par l'application uniquement).
        const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
        const count = maxPages ? Math.min(maxPages, doc.numPages) : doc.numPages;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const canvases: HTMLCanvasElement[] = [];
        for (let i = 1; i <= count; i++) {
          const page = await doc.getPage(i);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (width / base.width) * dpr });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = "100%";
          canvas.style.height = "auto";
          canvas.setAttribute("aria-label", `Page ${i} sur ${doc.numPages}`);
          canvas.setAttribute("role", "img");
          if (pageClassName) canvas.className = pageClassName;
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Canvas indisponible");
          const task = page.render({ canvasContext: ctx, viewport });
          tasks.push(task);
          await task.promise;
          if (cancelled) return;
          canvases.push(canvas);
        }
        if (cancelled) return;
        // Remplacement en une fois : pas de clignotement pendant la frappe.
        el.replaceChildren(...canvases);
        setFailed(false);
        onRendered?.(doc.numPages);
        void doc.destroy();
      } catch (e) {
        if (!cancelled && (e as { name?: string })?.name !== "RenderingCancelledException") {
          console.error(e);
          setFailed(true);
        }
      }
    })();

    return () => {
      cancelled = true;
      tasks.forEach((t) => t.cancel());
    };
  }, [blob, width, maxPages, pageClassName, onRendered]);

  return (
    <div className={cn("relative", className)}>
      <div ref={containerRef} className="flex flex-col gap-3" />
      {failed && (
        <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          L&apos;aperçu ne peut pas s&apos;afficher sur ce navigateur. Le téléchargement du PDF reste possible.
        </p>
      )}
    </div>
  );
}
