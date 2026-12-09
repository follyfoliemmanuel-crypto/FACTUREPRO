"use client";
import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Info, RefreshCw, RotateCcw, ShieldCheck, Sparkles, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/toast";
import { LogoUploader } from "./logo-uploader";
import { ThemePreview } from "./theme-preview";
import {
  STYLE_IDS,
  STYLE_META,
  activePalette,
  applyProposal,
  buildPalette,
  buildTheme,
  checkPaletteContrast,
  hasManualChanges,
  isHex,
  manualWarnings,
  normalizeHex,
  proposeFromAnalysis,
  resetToAuto,
  setManualColor,
  styleFor,
  variantCount,
  type BrandPalette,
  type DocumentStyleId,
  type ManualColors,
} from "@/lib/brand";
import type { DocumentType } from "@/lib/documents/types";
import { useWorkspace } from "@/lib/workspace/workspace-context";
import { cn } from "@/lib/utils";

type Target = "both" | DocumentType;

const PALETTE_ROWS: { key: keyof BrandPalette; label: string }[] = [
  { key: "primary", label: "Primaire" },
  { key: "secondary", label: "Secondaire" },
  { key: "accent", label: "Accent" },
  { key: "tableHeaderBg", label: "En-têtes de tableau" },
  { key: "boxBg", label: "Encadrés" },
  { key: "totalBg", label: "Bloc total" },
  { key: "text", label: "Texte principal" },
  { key: "textMuted", label: "Texte secondaire" },
  { key: "border", label: "Bordures" },
];

const MANUAL_FIELDS: { key: keyof ManualColors; label: string }[] = [
  { key: "primary", label: "Couleur primaire" },
  { key: "secondary", label: "Couleur secondaire" },
  { key: "accent", label: "Couleur d'accent" },
  { key: "total", label: "Couleur du total" },
  { key: "background", label: "Couleur de fond" },
];

export function BrandStudio() {
  const { company, brand, setBrand, pendingProposal, setPendingProposal, storageError } = useWorkspace();
  const toast = useToast();
  const [target, setTarget] = React.useState<Target>(brand.sameStyleForBoth ? "both" : "devis");
  const [previewType, setPreviewType] = React.useState<DocumentType>("devis");
  const [confirmReset, setConfirmReset] = React.useState(false);

  // Proposition affichée : celle du nouveau logo si elle existe, sinon celle du design actuel.
  const proposal = React.useMemo(
    () => pendingProposal ?? proposeFromAnalysis(brand.analysis, brand.variant),
    [pendingProposal, brand.analysis, brand.variant],
  );
  const analysis = proposal.analysis;
  const manualActive = brand.mode === "custom" && hasManualChanges(brand);
  // Ce que donnerait l'application d'un style (les couleurs personnalisées restent prioritaires).
  const proposedPalette = React.useMemo(
    () => (manualActive ? buildPalette(proposal.palette, brand.manual) : proposal.palette),
    [manualActive, proposal.palette, brand.manual],
  );
  const contrast = React.useMemo(() => checkPaletteContrast(proposedPalette), [proposedPalette]);
  const nVariants = variantCount(analysis);
  const current = activePalette(brand);
  const activeTheme = buildTheme(styleFor(brand, previewType), current);

  const isActive = (style: DocumentStyleId) => {
    const sameColors =
      !pendingProposal &&
      brand.autoRoles.primary === proposal.palette.primary &&
      brand.autoRoles.secondary === proposal.palette.secondary;
    if (!sameColors) return { devis: false, facture: false };
    return { devis: styleFor(brand, "devis") === style, facture: styleFor(brand, "facture") === style };
  };

  const apply = (style: DocumentStyleId) => {
    setBrand((b) => applyProposal(b, proposal, style, target));
    setPendingProposal(null);
    const where = target === "both" ? "devis et factures" : target === "devis" ? "devis" : "factures";
    toast({ kind: "success", title: `Design « ${STYLE_META[style].name} » appliqué`, description: `Pour vos ${where}.` });
  };

  const regenerate = () => {
    const next = (proposal.variant + 1) % nVariants;
    setPendingProposal(proposeFromAnalysis(analysis, next));
  };

  return (
    <div className="space-y-6">
      <p className={storageError ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"} role={storageError ? "alert" : undefined}>
        {storageError ?? "Vos choix sont enregistrés automatiquement dans votre compte."}
      </p>

      <Link href="/entreprise/personnalisation" className="flex items-center justify-between rounded-xl border bg-card p-4 font-semibold text-primary hover:border-primary/40">
        <span>Personnaliser mes documents</span>
        <span aria-hidden>→</span>
      </Link>

      {pendingProposal && (
        <div className="flex items-start gap-3 rounded-xl border border-accent bg-accent/15 p-4 text-sm animate-fade-up">
          <Sparkles className="mt-0.5 size-5 shrink-0 text-[hsl(30_70%_30%)]" />
          <p>
            <span className="font-semibold">Nouvelles propositions prêtes.</span> Vos documents gardent leur design actuel
            tant que vous n&apos;appliquez pas l&apos;un des trois designs ci-dessous.
          </p>
        </div>
      )}

      {/* 1. LOGO + COULEURS DÉTECTÉES + PALETTE */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Logo et couleurs détectées</CardTitle>
            <CardDescription>Analyse automatique des pixels, sans service externe.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <LogoUploader />
            {analysis && analysis.colors.length > 0 ? (
              <div>
                <div className="flex h-10 overflow-hidden rounded-lg border" role="img" aria-label="Répartition des couleurs du logo">
                  {analysis.colors.map((c) => (
                    <div key={c.hex} style={{ backgroundColor: c.hex, flexGrow: Math.max(c.share, 0.04) }} title={`${c.hex} · ${Math.round(c.share * 100)} %`} />
                  ))}
                </div>
                <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                  {analysis.colors.map((c) => (
                    <li key={c.hex} className="flex items-center gap-1.5">
                      <span className="size-3 rounded-full border" style={{ backgroundColor: c.hex }} />
                      <span className="font-mono uppercase">{c.hex}</span>
                      <span className="text-muted-foreground">{Math.round(c.share * 100)} %</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-muted-foreground">
                  {analysis.background === "transparent" && "Fond transparent ignoré. "}
                  {analysis.background === "white" && "Fond blanc écarté de l'analyse. "}
                  {analysis.background === "solid" && "Fond uni détecté et traité à part. "}
                  {analysis.isMonochrome && "Logo monochrome : palette sobre et neutre proposée."}
                </p>
              </div>
            ) : (
              <p className="flex items-start gap-2 rounded-lg bg-secondary p-3 text-sm text-muted-foreground">
                <Info className="mt-0.5 size-4 shrink-0" />
                {company.logoUrl
                  ? "Aucune couleur exploitable détectée : palette par défaut FACTURE PRO."
                  : "Importez votre logo pour obtenir des designs à vos couleurs. En attendant, la palette FACTURE PRO est utilisée."}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Palette générée</CardTitle>
              <CardDescription>
                {manualActive ? "Avec vos couleurs personnalisées." : "Harmonisée et ajustée pour la lisibilité."}
              </CardDescription>
            </div>
            {nVariants > 1 && (
              <Button variant="outline" size="sm" onClick={regenerate}>
                <RefreshCw /> Régénérer
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-3">
              {PALETTE_ROWS.map((r) => (
                <li key={r.key} className="overflow-hidden rounded-lg border">
                  <div className="h-10" style={{ backgroundColor: proposedPalette[r.key] }} />
                  <div className="px-2 py-1.5">
                    <p className="truncate text-[11px] font-semibold">{r.label}</p>
                    <p className="font-mono text-[10px] uppercase text-muted-foreground">{proposedPalette[r.key]}</p>
                  </div>
                </li>
              ))}
            </ul>
            <ContrastSummary checks={contrast} />
            {nVariants > 1 && (
              <p className="text-xs text-muted-foreground">
                Variante {proposal.variant + 1} sur {nVariants} : « Régénérer » change la couleur principale parmi celles
                de votre logo.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 2. TROIS PROPOSITIONS */}
      <section data-guide="personalization-content" aria-labelledby="styles-title" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="styles-title" className="font-display text-xl font-extrabold">
              Trois designs à vos couleurs
            </h2>
            <p className="text-sm text-muted-foreground">Choisissez celui qui correspond à votre activité.</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground">Appliquer à</span>
            <Segmented
              ariaLabel="Documents concernés"
              value={target}
              onChange={setTarget}
              options={[
                { value: "both", label: "Devis et factures" },
                { value: "devis", label: "Devis" },
                { value: "facture", label: "Factures" },
              ]}
            />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {STYLE_IDS.map((id) => {
            const meta = STYLE_META[id];
            const active = isActive(id);
            const theme = buildTheme(id, proposedPalette);
            return (
              <Card key={id} className={cn("flex flex-col", (active.devis || active.facture) && "ring-2 ring-primary")}>
                <div className="p-3 pb-0">
                  <ThemePreview theme={theme} company={company} type={target === "facture" ? "facture" : "devis"} thumbnail />
                </div>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{meta.name}</CardTitle>
                    {active.devis && <Badge>Actif · devis</Badge>}
                    {active.facture && <Badge>Actif · factures</Badge>}
                  </div>
                  <CardDescription>{meta.description}</CardDescription>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-semibold">Idéal pour :</span> {meta.idealFor}
                  </p>
                </CardHeader>
                <div className="mt-auto p-4 pt-2 sm:p-5 sm:pt-2">
                  <Button
                    data-guide={id === STYLE_IDS[0] ? "personalization-apply" : undefined}
                    className="w-full"
                    variant={active.devis || active.facture ? "outline" : "default"}
                    onClick={() => apply(id)}
                  >
                    {active.devis || active.facture ? <CheckCircle2 /> : null}
                    Appliquer ce design
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 3. PERSONNALISATION + APERÇU ACTIF */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Personnalisation</CardTitle>
            <CardDescription>Automatique (depuis le logo) ou couleurs choisies par vous.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <Segmented
              ariaLabel="Mode de couleurs"
              className="w-full"
              value={brand.mode}
              onChange={(mode) => setBrand((b) => ({ ...b, mode }))}
              options={[
                { value: "auto", label: "Automatique" },
                { value: "custom", label: "Personnalisé" },
              ]}
            />
            {brand.mode === "auto" ? (
              <p className="text-sm text-muted-foreground">
                Les couleurs proviennent de votre logo.
                {hasManualChanges(brand) && " Vos couleurs personnalisées sont conservées et réactivables à tout moment."}
              </p>
            ) : (
              <div className="space-y-3">
                {MANUAL_FIELDS.map((f) => (
                  <ColorField
                    key={f.key}
                    label={f.label}
                    id={`manual-${f.key}`}
                    value={brand.manual[f.key]}
                    fallback={
                      f.key === "total"
                        ? current.totalBg
                        : f.key === "background"
                          ? current.background
                          : f.key === "title"
                            ? current.primaryText
                            : f.key === "table"
                              ? current.tableHeaderBg
                              : f.key === "border"
                                ? current.border
                                : current[f.key as "primary" | "secondary" | "accent"]
                    }
                    onChange={(v) => setBrand((b) => setManualColor(b, f.key, v))}
                  />
                ))}
                {manualWarnings(brand.autoRoles, brand.manual).map((w) => (
                  <p key={w} className="flex items-start gap-2 text-[13px] text-[hsl(30_70%_28%)]">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {w}
                  </p>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2 border-t pt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={!hasManualChanges(brand) && brand.mode === "auto"}
                onClick={() => (hasManualChanges(brand) ? setConfirmReset(true) : setBrand(resetToAuto))}
              >
                <RotateCcw /> Restaurer le design automatique
              </Button>
            </div>
            <div className="rounded-lg bg-secondary/70 p-3 text-sm">
              <p className="font-semibold">Design actuel</p>
              <p className="text-muted-foreground">
                Devis : {STYLE_META[styleFor(brand, "devis")].name} · Factures : {STYLE_META[styleFor(brand, "facture")].name}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Aperçu du design actif</CardTitle>
              <CardDescription>Mis à jour à chaque modification.</CardDescription>
            </div>
            <Segmented
              ariaLabel="Type de document à prévisualiser"
              value={previewType}
              onChange={setPreviewType}
              options={[
                { value: "devis", label: "Devis" },
                { value: "facture", label: "Facture" },
              ]}
            />
          </CardHeader>
          <CardContent>
            <ThemePreview theme={activeTheme} company={company} type={previewType} />
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revenir aux couleurs du logo ?</AlertDialogTitle>
            <AlertDialogDescription>
              Vos couleurs personnalisées seront supprimées. Le style choisi (classique, moderne ou élégant) est conservé.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              destructive
              onClick={() => {
                setBrand(resetToAuto);
                toast({ kind: "success", title: "Design automatique restauré" });
              }}
            >
              Supprimer mes couleurs
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ContrastSummary({ checks }: { checks: ReturnType<typeof checkPaletteContrast> }) {
  const failed = checks.filter((c) => !c.ok);
  return (
    <details className="rounded-lg border p-3 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
        {failed.length === 0 ? <ShieldCheck className="size-4 text-success" /> : <TriangleAlert className="size-4 text-warning" />}
        Lisibilité : {checks.length - failed.length}/{checks.length} contrôles réussis
      </summary>
      <ul className="mt-3 space-y-1.5">
        {checks.map((c) => (
          <li key={c.label} className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2">
              <span className="flex h-5 w-8 items-center justify-center rounded text-[10px] font-bold" style={{ backgroundColor: c.bg, color: c.fg }}>
                Aa
              </span>
              {c.label}
            </span>
            <span className={cn("font-mono", c.ok ? "text-success" : "text-destructive")}>
              {c.ratio.toFixed(1)}:1 {c.ok ? "✓" : `< ${c.min}`}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function ColorField({
  id,
  label,
  value,
  fallback,
  onChange,
}: {
  id: string;
  label: string;
  value: string | undefined;
  fallback: string;
  onChange: (v: string | undefined) => void;
}) {
  const shown = value ?? fallback;
  const [text, setText] = React.useState(shown);
  const [prevShown, setPrevShown] = React.useState(shown);
  if (prevShown !== shown) {
    setPrevShown(shown);
    setText(shown);
  }
  const invalid = text.trim() !== "" && !isHex(text.startsWith("#") ? text : `#${text}`);

  return (
    <div className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-end gap-2">
      <label className="relative size-11 cursor-pointer overflow-hidden rounded-lg border shadow-sm" style={{ backgroundColor: shown }}>
        <span className="sr-only">Sélecteur pour {label}</span>
        <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={shown} onChange={(e) => onChange(e.target.value)} />
      </label>
      <div>
        <Label htmlFor={id} className="text-xs">
          {label} {!value && <span className="font-normal text-muted-foreground">(auto)</span>}
        </Label>
        <Input
          id={id}
          className="mt-1 h-10 font-mono uppercase"
          value={text}
          maxLength={7}
          invalid={invalid}
          onChange={(e) => {
            setText(e.target.value);
            const v = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
            if (/^#[0-9a-f]{6}$/i.test(v)) onChange(normalizeHex(v));
          }}
        />
      </div>
      {value ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange(undefined)} aria-label={`Revenir à la couleur automatique pour ${label}`}>
          Auto
        </Button>
      ) : (
        <span className="w-[52px]" />
      )}
    </div>
  );
}
