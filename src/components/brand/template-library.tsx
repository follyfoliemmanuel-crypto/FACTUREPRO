"use client";
import * as React from "react";
import { Check, Eye, Search, Star, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { ThemePreview } from "./theme-preview";
import { activePalette, buildTheme } from "@/lib/brand";
import { DOCUMENT_TEMPLATES, TEMPLATE_CATEGORIES, type DocumentTemplateItem, type TemplateCategoryId } from "@/lib/brand/templates";
import type { DocumentType } from "@/lib/documents/types";
import { useWorkspace } from "@/lib/workspace/workspace-context";
import { saveDocumentSettingsAction } from "@/app/(app)/actions";
import { cn } from "@/lib/utils";

const FAV_KEY = "fp:template-favorites:v1";

export function TemplateLibrary({
  initialType = "facture",
  onSelectTemplate,
}: {
  initialType?: DocumentType;
  /** Si fourni (ex. depuis l'éditeur de document), applique le modèle sans quitter la page. */
  onSelectTemplate?: (tpl: DocumentTemplateItem) => void;
}) {
  const { company, brand, setBrand, documentSettings, setDocumentSettings } = useWorkspace();
  const toast = useToast();
  const [docType, setDocType] = React.useState<DocumentType>(initialType);
  const [category, setCategory] = React.useState<TemplateCategoryId | "all">("all");
  const [query, setQuery] = React.useState("");
  const [onlyFavorites, setOnlyFavorites] = React.useState(false);
  const [favorites, setFavorites] = React.useState<string[]>([]);
  const [previewTpl, setPreviewTpl] = React.useState<DocumentTemplateItem | null>(null);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(FAV_KEY);
      if (raw) setFavorites(JSON.parse(raw) as string[]);
    } catch {
      /* ignore */
    }
  }, []);

  function toggleFavorite(id: string) {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(FAV_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  const palette = React.useMemo(() => activePalette(brand), [brand]);
  const activeStyleId = docType === "devis" ? brand.quoteStyle : brand.invoiceStyle;

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return DOCUMENT_TEMPLATES.filter((t) => {
      if (category !== "all" && t.category !== category) return false;
      if (onlyFavorites && !favorites.includes(t.id)) return false;
      if (q && !`${t.name} ${t.description} ${t.idealFor}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [category, onlyFavorites, favorites, query]);

  async function applyTemplate(tpl: DocumentTemplateItem) {
    if (onSelectTemplate) {
      onSelectTemplate(tpl);
      toast({ kind: "success", title: `Modèle « ${tpl.name} » appliqué` });
      return;
    }
    const nextBrand = {
      ...brand,
      sameStyleForBoth: false,
      ...(docType === "devis" ? { quoteStyle: tpl.styleId } : { invoiceStyle: tpl.styleId }),
    };
    setBrand(() => nextBrand);
    const nextSettings = tpl.preset ? { ...documentSettings, ...tpl.preset } : documentSettings;
    if (tpl.preset) {
      setDocumentSettings(nextSettings);
      const res = await saveDocumentSettingsAction(nextSettings);
      if (!res.ok) {
        toast({ kind: "error", title: "Modèle non enregistré", description: res.error });
        return;
      }
    }
    toast({ kind: "success", title: `Modèle « ${tpl.name} » défini par défaut`, description: `Pour vos ${docType === "devis" ? "devis" : "factures"}.` });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          value={docType}
          onChange={setDocType}
          ariaLabel="Type de document pour les modèles"
          options={[
            { value: "facture", label: "Modèles de Factures" },
            { value: "devis", label: "Modèles de Devis" },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un style ou métier…"
              className="pl-9"
            />
          </div>
          <Button
            type="button"
            variant={onlyFavorites ? "default" : "outline"}
            size="sm"
            onClick={() => setOnlyFavorites((v) => !v)}
          >
            <Star className={cn("size-4", onlyFavorites && "fill-current")} /> Favoris ({favorites.length})
          </Button>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {TEMPLATE_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
              category === cat.id
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
          Aucun modèle ne correspond à votre recherche.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tpl) => {
            const theme = buildTheme(tpl.styleId, palette);
            const customization = tpl.preset ? { ...documentSettings, ...tpl.preset } : documentSettings;
            const isSelected = activeStyleId === tpl.styleId;
            const isFav = favorites.includes(tpl.id);

            return (
              <div
                key={tpl.id}
                className={cn(
                  "flex flex-col overflow-hidden rounded-xl border bg-card shadow-card transition-all",
                  isSelected && "ring-2 ring-primary",
                )}
              >
                <div className="relative">
                  <ThemePreview
                    theme={theme}
                    company={company}
                    type={docType}
                    customization={customization}
                    thumbnail
                    className="rounded-none border-b"
                  />
                  <button
                    type="button"
                    onClick={() => toggleFavorite(tpl.id)}
                    aria-label={isFav ? "Retirer des favoris" : "Ajouter aux favoris"}
                    className="absolute right-2 top-2 rounded-full bg-card/90 p-1.5 shadow-sm backdrop-blur hover:bg-card"
                  >
                    <Star className={cn("size-4", isFav ? "fill-amber-400 text-amber-500" : "text-muted-foreground")} />
                  </button>
                  {tpl.badge && (
                    <Badge className="absolute left-2 top-2" variant="neutral">
                      {tpl.badge}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-base font-bold">{tpl.name}</h3>
                    {isSelected && <Badge variant="default">Actif</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{tpl.description}</p>
                  <p className="mt-2 text-[11px] font-medium text-primary/80">Idéal : {tpl.idealFor}</p>

                  <div className="mt-4 flex flex-wrap gap-2 pt-2">
                    <Button type="button" variant="outline" size="sm" className="flex-1" onClick={() => setPreviewTpl(tpl)}>
                      <Eye className="size-3.5" /> Prévisualiser
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="flex-1"
                      onClick={() => void applyTemplate(tpl)}
                    >
                      {isSelected ? <Check className="size-3.5" /> : null}
                      Utiliser ce modèle
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewTpl && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-label={`Aperçu ${previewTpl.name}`}
          onClick={() => setPreviewTpl(null)}
        >
          <div
            className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div>
                <h3 className="font-display text-base font-bold">{previewTpl.name}</h3>
                <p className="text-xs text-muted-foreground">{previewTpl.description}</p>
              </div>
              <button type="button" onClick={() => setPreviewTpl(null)} className="rounded-lg p-1.5 hover:bg-secondary" aria-label="Fermer">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <ThemePreview
                theme={buildTheme(previewTpl.styleId, palette)}
                company={company}
                type={docType}
                customization={previewTpl.preset ? { ...documentSettings, ...previewTpl.preset } : documentSettings}
              />
            </div>
            <div className="flex justify-end gap-2 border-t px-4 py-3">
              <Button type="button" variant="outline" onClick={() => setPreviewTpl(null)}>
                Fermer
              </Button>
              <Button
                type="button"
                onClick={() => {
                  void applyTemplate(previewTpl);
                  setPreviewTpl(null);
                }}
              >
                Utiliser ce modèle
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
