"use client";
/**
 * Affiche un PDF (Blob) page par page dans des <canvas>, via pdf.js.
 * Pourquoi pas un <iframe> : Chrome sur Android n'affiche pas les PDF intégrés.
 * L'aperçu montre donc le fichier PDF réel, identique au téléchargement.
 */
import * as React from "react";
import { cn } from "@/lib/utils";

/** Sous-ensemble de l'API pdf.js utilisée ici. */
interface PdfJs {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(src: { data: Uint8Array; isEvalSupported?: boolean }): {
    promise: Promise<{
      numPages: number;
      getPage(n: number): Promise<{
        getViewport(o: { scale: number }): { width: number; height: number };
        render(o: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }): {
          promise: Promise<void>;
          cancel(): void;
        };
      }>;
      destroy(): Promise<void>;
    }>;
  };
}

let pdfjsPromise: Promise<PdfJs> | null = null;

/**
 * pdf.js 3.11.174 (build « legacy », compatible anciens Android) est servi tel
 * quel depuis public/pdfjs/ : il n'est PAS empaqueté par Next.js, donc aucune
 * dépendance npm ni configuration Turbopack à maintenir.
 */
function loadPdfJs(): Promise<PdfJs> {
  if (!pdfjsPromise) {
    pdfjsPromise = new Promise<PdfJs>((resolve, reject) => {
      const w = window as unknown as { pdfjsLib?: PdfJs };
      const done = () => {
        if (!w.pdfjsLib) return reject(new Error("pdf.js indisponible"));
        w.pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.js";
        resolve(w.pdfjsLib);
      };
      if (w.pdfjsLib) return done();
      const s = document.createElement("script");
      s.src = "/pdfjs/pdf.min.js";
      s.async = true;
      s.onload = done;
      s.onerror = () => {
        pdfjsPromise = null; // nouvel essai au prochain aperçu
        reject(new Error("Chargement de pdf.js impossible"));
      };
      document.head.appendChild(s);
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
