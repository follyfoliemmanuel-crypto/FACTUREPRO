"use client";
import * as React from "react";
import { Loader2 } from "lucide-react";
import { PdfCanvas } from "@/pdf/pdf-canvas";
import { usePdfBlob } from "@/pdf/use-pdf-blob";
import type { DocumentPdfProps } from "@/pdf/document-pdf";
import type { DocumentTheme } from "@/lib/brand/types";
import type { CompanyInfo, DocumentType } from "@/lib/documents/types";
import { sampleDraft, sampleTotals } from "@/lib/documents/sample";
import { cn } from "@/lib/utils";

/**
 * Aperçu d'un thème sur un document d'exemple, rendu par le MÊME moteur PDF
 * que les vrais documents (cohérence aperçu / téléchargement garantie).
 */
export function ThemePreview({
  theme,
  company,
  type,
  thumbnail = false,
  className,
  customization,
}: {
  theme: DocumentTheme;
  company: CompanyInfo;
  type: DocumentType;
  thumbnail?: boolean;
  className?: string;
  customization?: import("@/lib/documents/customization").DocumentCustomization;
}) {
  const props: DocumentPdfProps = React.useMemo(() => {
    const draft = sampleDraft(type);
    return {
      draft,
      totals: sampleTotals(draft),
      theme,
      company: { ...company, name: company.name.trim() || "Votre entreprise" },
      customization,
    };
  }, [theme, company, type, customization]);
  const { blob, status } = usePdfBlob(props, thumbnail ? 150 : 250);

  return (
    <div className={cn("relative overflow-hidden rounded-lg bg-[hsl(40_10%_90%)]", thumbnail ? "p-2" : "p-3 sm:p-4", className)}>
      {!blob && <div className="aspect-[210/297] w-full animate-pulse rounded bg-card/70" />}
      {status === "rendering" && blob && (
        <Loader2 className="absolute right-2 top-2 z-10 size-4 animate-spin text-muted-foreground" aria-label="Mise à jour" />
      )}
      <PdfCanvas blob={blob} maxPages={1} pageClassName="rounded-sm bg-white shadow-md" />
    </div>
  );
}
