"use client";
import { DOCUMENT_LABEL, type DocumentType } from "./documents/types";

export function pdfFileName(type: DocumentType, numero: string | null, clientName: string): string {
  const slug = clientName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 40);
  return [DOCUMENT_LABEL[type], numero ?? "brouillon", slug].filter(Boolean).join("-") + ".pdf";
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Le partage natif de fichiers (Android Chrome notamment) est-il disponible ? */
export function canShareFiles(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
  try {
    const probe = new File([new Blob(["x"], { type: "application/pdf" })], "test.pdf", { type: "application/pdf" });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export type ShareOutcome = "shared" | "cancelled" | "unsupported";

export async function shareFile(blob: Blob, fileName: string, title: string, text: string): Promise<ShareOutcome> {
  const file = new File([blob], fileName, { type: "application/pdf" });
  if (!navigator.canShare?.({ files: [file] })) return "unsupported";
  try {
    await navigator.share({ files: [file], title, text });
    return "shared";
  } catch (e) {
    if ((e as DOMException)?.name === "AbortError") return "cancelled";
    throw e;
  }
}
