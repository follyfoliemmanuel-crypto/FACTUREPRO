"use client";
import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { ThemePreview } from "./theme-preview";
import { DEFAULT_DOCUMENT_CUSTOMIZATION, type DocumentCustomization, type DocumentSectionId } from "@/lib/documents/customization";
import { addCustomUnitAction, resetDocumentSettingsAction, saveDocumentSettingsAction } from "@/app/(app)/actions";
import { downloadBlob } from "@/lib/share";
import { renderDocumentPdf } from "@/pdf/render-client";
import { sampleDraft, sampleTotals } from "@/lib/documents/sample";
import { defaultBrandSettings } from "@/lib/brand";
import { useWorkspace } from "@/lib/workspace/workspace-context";
import { styleFor, buildPalette, buildTheme, activePalette, STYLE_IDS, STYLE_META } from "@/lib/brand";
import type { DocumentType } from "@/lib/documents/types";

type BlockKey = keyof DocumentCustomization["blocks"];

const BLOCK_LABELS: { key: BlockKey; label: string }[] = [
  { key: "companyHeader", label: "En-tête de l'entreprise" },
  { key: "logo", label: "Logo" },
  { key: "client", label: "Informations du client" },
  { key: "documentInfo", label: "Numéro et date du document" },
  { key: "items", label: "Tableau des articles" },
  { key: "reference", label: "Référence" },
  { key: "description", label: "Désignation" },
  { key: "details", label: "Description" },
  { key: "quantity", label: "Quantité" },
  { key: "unit", label: "Unité" },
  { key: "unitPrice", label: "Prix unitaire" },
  { key: "discount", label: "Remise" },
  { key: "totalColumn", label: "Total ligne" },
  { key: "subtotal", label: "Sous-total" },
  { key: "discounts", label: "Remises globales" },
  { key: "total", label: "Total général" },
  { key: "paymentTerms", label: "Conditions de paiement" },
  { key: "signature", label: "Signature" },
  { key: "stamp", label: "Cachet" },
  { key: "footer", label: "Pied de page" },
];

const SECTION_OPTIONS: { value: DocumentSectionId; label: string }[] = [
  { value: "paymentMobile", label: "Paiement mobile" },
  { value: "payment", label: "Paiement / conditions" },
  { value: "notes", label: "Notes" },
  { value: "paymentTerms", label: "Conditions de paiement" },
  { value: "signature", label: "Signature" },
  { value: "custom", label: "Champs personnalisés" },
];

export function DocumentCustomizer({ initial, customUnits = [] }: { initial: DocumentCustomization; customUnits?: string[] }) {
  const { company, brand, setBrand } = useWorkspace();
  const toast = useToast();
  const [value, setValue] = React.useState<DocumentCustomization>(initial);
  const [type, setType] = React.useState<DocumentType>("devis");
  const [saving, setSaving] = React.useState(false);
  const [unitName, setUnitName] = React.useState("");
  const [units, setUnits] = React.useState(customUnits);

  const update = <K extends keyof DocumentCustomization>(key: K, v: DocumentCustomization[K]) => setValue((x) => ({ ...x, [key]: v }));
  const toggleBlock = (key: BlockKey) => setValue((x) => ({ ...x, blocks: { ...x.blocks, [key]: !x.blocks[key] } }));
  const setBlock = (key: BlockKey, checked: boolean) => setValue((x) => ({ ...x, blocks: { ...x.blocks, [key]: checked } }));
  const setManual = (key: keyof typeof brand.manual, v: string) =>
    setBrand((b) => ({ ...b, mode: "custom", manual: { ...b.manual, [key]: v } }));
  const styleKey = type === "devis" ? "quoteStyle" : "invoiceStyle";
  const currentStyle = styleFor(brand, type);

  const palette = activePalette(brand);
  const style = styleFor(brand, type);
  const theme = React.useMemo(() => buildTheme(style, palette ?? buildPalette({ primary: "#0b6e4f", secondary: "#1f3a4d", accent: "#e0a030" })), [style, palette]);

  async function save() {
    setSaving(true);
    try {
      const res = await saveDocumentSettingsAction(value);
      if (!res.ok) throw new Error(res.error);
      toast({ kind: "success", title: "Personnalisation enregistrée" });
    } catch {
      toast({ kind: "error", title: "Enregistrement impossible" });
    } finally {
      setSaving(false);
    }
  }

  async function reset() {
    const res = await resetDocumentSettingsAction();
    if (res.ok) {
      setValue(DEFAULT_DOCUMENT_CUSTOMIZATION);
      setBrand(() => defaultBrandSettings());
    }
  }

  async function downloadExample() {
    const draft = sampleDraft(type);
    const blob = await renderDocumentPdf({
      draft,
      totals: sampleTotals(draft),
      company,
      theme,
      customization: value,
    });
    downloadBlob(blob, type === "devis" ? "exemple-devis.pdf" : "exemple-facture.pdf");
  }

  function preview() {
    document.getElementById("document-preview")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function saveUnit() {
    const res = await addCustomUnitAction(unitName);
    if (!res.ok) {
      toast({ kind: "error", title: "Unité non ajoutée", description: res.error });
      return;
    }
    const cleaned = unitName.trim().replace(/\s+/g, " ").slice(0, 40);
    setUnits((u) => (u.includes(cleaned) ? u : [...u, cleaned].sort((a, b) => a.localeCompare(b))));
    setUnitName("");
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Personnaliser mes documents</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Toggle label="Même modèle pour les factures et devis" checked={brand.sameStyleForBoth} onChange={(v) => setBrand((b) => ({ ...b, sameStyleForBoth: v }))} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Modèle pour les devis" htmlFor="quoteStyle">
                <select id="quoteStyle" className="h-11 w-full rounded-lg border bg-card px-3" value={brand.quoteStyle} onChange={(e) => setBrand((b) => ({ ...b, quoteStyle: e.target.value as typeof b.quoteStyle }))}>
                  {STYLE_IDS.map((id) => <option key={id} value={id}>{STYLE_META[id].name}</option>)}
                </select>
              </Field>
              <Field label="Modèle pour les factures" htmlFor="invoiceStyle">
                <select id="invoiceStyle" className="h-11 w-full rounded-lg border bg-card px-3" value={brand.invoiceStyle} onChange={(e) => setBrand((b) => ({ ...b, invoiceStyle: e.target.value as typeof b.invoiceStyle }))} disabled={brand.sameStyleForBoth}>
                  {STYLE_IDS.map((id) => <option key={id} value={id}>{STYLE_META[id].name}</option>)}
                </select>
              </Field>
            </div>
            <p className="text-xs text-muted-foreground">Classique, Moderne, Elegant, Minimaliste, Corporate + autres modèles. Preview + PDF appliquent le même rendu. Modifications pour nouveaux documents.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Couleurs</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Toggle label="Couleurs automatiques du logo" checked={brand.mode === "auto"} onChange={(v) => setBrand((b) => ({ ...b, mode: v ? "auto" : "custom" }))} />
            <ColorInput label="Couleur principale" value={brand.manual.primary ?? palette?.primary ?? "#0b6e4f"} onChange={(v) => setManual("primary", v)} />
            <ColorInput label="Couleur secondaire" value={brand.manual.secondary ?? palette?.secondary ?? "#1f3a4d"} onChange={(v) => setManual("secondary", v)} />
            <ColorInput label="Couleur d'accent" value={brand.manual.accent ?? palette?.accent ?? "#e0a030"} onChange={(v) => setManual("accent", v)} />
            <ColorInput label="Couleur des titres" value={brand.manual.title ?? palette?.primaryText ?? "#1c2321"} onChange={(v) => setManual("title", v)} />
            <ColorInput label="Couleur des tableaux" value={brand.manual.table ?? palette?.tableHeaderBg ?? "#0b6e4f"} onChange={(v) => setManual("table", v)} />
            <ColorInput label="Couleur des bordures" value={brand.manual.border ?? palette?.border ?? "#d9e0dd"} onChange={(v) => setManual("border", v)} />
            <ColorInput label="Couleur du total" value={brand.manual.total ?? palette?.totalBg ?? "#0b6e4f"} onChange={(v) => setManual("total", v)} />
            <ColorInput label="Fond" value={brand.manual.background ?? palette?.background ?? "#ffffff"} onChange={(v) => setManual("background", v)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Identité visuelle</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">Logo et analyse automatique conservées. Tout est appliqué à l&apos;aperçu et au PDF.</p>
            <Link href="/entreprise/design" className="font-semibold text-primary hover:underline">Autres couleurs et designs →</Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>En-tête et logo</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Toggle label="Afficher le logo" checked={value.showLogo && value.blocks.logo} onChange={(v) => { update("showLogo", v); setBlock("logo", v); }} />
            <Toggle label="Afficher les informations de l'entreprise" checked={value.showCompany && value.blocks.companyHeader} onChange={(v) => { update("showCompany", v); setBlock("companyHeader", v); }} />
            <Toggle label="Afficher les informations du client" checked={value.showClient && value.blocks.client} onChange={(v) => { update("showClient", v); setBlock("client", v); }} />
            <Toggle label="Afficher numéro, date, échéance" checked={value.showDocumentInfo && value.blocks.documentInfo} onChange={(v) => { update("showDocumentInfo", v); setBlock("documentInfo", v); }} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Taille logo" htmlFor="logoSize"><Input id="logoSize" type="number" min={32} max={140} value={value.logoSize} onChange={(e) => update("logoSize", Number(e.target.value) || 90)} /></Field>
              <Field label="Position logo" htmlFor="logoPosition"><select id="logoPosition" className="h-11 w-full rounded-lg border bg-card px-3" value={value.logoPosition} onChange={(e) => update("logoPosition", e.target.value as DocumentCustomization["logoPosition"])}><option value="left">Gauche</option><option value="center">Centre</option><option value="right">Droite</option></select></Field>
              <Field label="Coordonnées entreprise" htmlFor="companyPosition"><select id="companyPosition" className="h-11 w-full rounded-lg border bg-card px-3" value={value.companyPosition} onChange={(e) => update("companyPosition", e.target.value as DocumentCustomization["companyPosition"])}><option value="left">Gauche</option><option value="right">Droite</option></select></Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Organisation des éléments</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Field label="Coordonnées client" htmlFor="clientPosition"><select id="clientPosition" className="h-11 w-full rounded-lg border bg-card px-3" value={value.clientPosition} onChange={(e) => update("clientPosition", e.target.value as DocumentCustomization["clientPosition"])}><option value="full">Pleine largeur</option><option value="left">Gauche</option><option value="right">Droite</option></select></Field>
            <Field label="Numéro + date + échéance" htmlFor="documentInfoPosition"><select id="documentInfoPosition" className="h-11 w-full rounded-lg border bg-card px-3" value={value.documentInfoPosition} onChange={(e) => update("documentInfoPosition", e.target.value as DocumentCustomization["documentInfoPosition"])}><option value="right">Droite</option><option value="left">Gauche / alignement</option></select></Field>
            <Field label="Présentation tableau articles" htmlFor="itemsTable"><select id="itemsTable" className="h-11 w-full rounded-lg border bg-card px-3" value={value.itemsTable} onChange={(e) => update("itemsTable", e.target.value as DocumentCustomization["itemsTable"])}><option value="simple">Simple</option><option value="striped">Lignes alternées</option><option value="bordered">Bordures renforcées</option></select></Field>
            <Field label="Position totaux + montant final" htmlFor="totalsPosition"><select id="totalsPosition" className="h-11 w-full rounded-lg border bg-card px-3" value={value.totalsPosition} onChange={(e) => update("totalsPosition", e.target.value as DocumentCustomization["totalsPosition"])}><option value="right">Droite</option><option value="left">Gauche</option><option value="center">Centre</option></select></Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Typographie et mise en page</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Field label="Police" htmlFor="fontFamily"><select id="fontFamily" className="h-11 w-full rounded-lg border bg-card px-3" value={value.fontFamily} onChange={(e) => update("fontFamily", e.target.value as DocumentCustomization["fontFamily"])}><option value="Helvetica">Helvetica</option><option value="Times-Roman">Times / Serif</option><option value="Courier">Courier</option></select></Field>
            <Field label="Taille texte" htmlFor="bodyFontSize"><Input id="bodyFontSize" type="number" min={7} max={14} step={0.5} value={value.bodyFontSize} onChange={(e) => update("bodyFontSize", Number(e.target.value) || 9.5)} /></Field>
            <Field label="Taille titres" htmlFor="titleSize"><Input id="titleSize" type="number" min={12} max={32} value={value.titleSize} onChange={(e) => update("titleSize", Number(e.target.value) || 20)} /></Field>
            <Field label="Marges" htmlFor="margins"><Input id="margins" type="number" min={24} max={60} value={value.margins} onChange={(e) => update("margins", Number(e.target.value) || 36)} /></Field>
            <Field label="Espacements" htmlFor="spacing"><Input id="spacing" type="number" min={6} max={32} value={value.spacing} onChange={(e) => update("spacing", Number(e.target.value) || 16)} /></Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Textes personnalisés</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Field label="Titre du document" htmlFor="documentTitle" optional><Input id="documentTitle" value={value.documentTitle} maxLength={80} onChange={(e) => update("documentTitle", e.target.value)} /></Field>
            <Field label="Titre client" htmlFor="clientLabel" optional><Input id="clientLabel" value={value.clientLabel} maxLength={80} onChange={(e) => update("clientLabel", e.target.value)} /></Field>
            <Field label="Titre tableau" htmlFor="itemsLabel" optional><Input id="itemsLabel" value={value.itemsLabel} maxLength={80} onChange={(e) => update("itemsLabel", e.target.value)} /></Field>
            <Field label="Titre total" htmlFor="totalLabel" optional><Input id="totalLabel" value={value.totalLabel} maxLength={80} onChange={(e) => update("totalLabel", e.target.value)} /></Field>
            <Field label="Conditions de paiement" htmlFor="paymentTerms" optional><Textarea id="paymentTerms" value={value.paymentTerms} maxLength={800} onChange={(e) => { update("paymentTerms", e.target.value); if (e.target.value.trim()) setBlock("paymentTerms", true); }} /></Field>
            <Field label="Note personnalisée" htmlFor="note" optional><Textarea id="note" value={value.note} maxLength={800} onChange={(e) => update("note", e.target.value)} /></Field>
            <Field label="Pied de page" htmlFor="footerText" optional><Input id="footerText" value={value.footerText} maxLength={300} onChange={(e) => update("footerText", e.target.value)} /></Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Champs personnalisés</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {value.customFields.map((f, i) => (
              <div key={f.id} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <Input placeholder="Libellé" value={f.label} onChange={(e) => update("customFields", value.customFields.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
                <Input placeholder="Valeur" value={f.value} onChange={(e) => update("customFields", value.customFields.map((x, j) => j === i ? { ...x, value: e.target.value } : x))} />
                <Button type="button" variant="ghost" size="sm" onClick={() => update("customFields", value.customFields.filter((_, j) => j !== i))}>Retirer</Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" disabled={value.customFields.length >= 12} onClick={() => update("customFields", [...value.customFields, { id: `field-${Date.now()}`, label: "", value: "" }])}>Ajouter un champ</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Colonnes et blocs</CardTitle></CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {BLOCK_LABELS.map((b) => <Toggle key={b.key} label={b.label} checked={value.blocks[b.key]} onChange={() => toggleBlock(b.key)} />)}
          </CardContent>
        </Card>

        <details className="rounded-xl border p-4">
          <summary className="cursor-pointer font-semibold">Ordre des sections</summary>
          <div className="mt-3 space-y-2">
            {value.sectionOrder.map((id, index) => (
              <div key={id} className="flex items-center justify-between rounded-lg bg-secondary p-2 text-sm">
                <span>{SECTION_OPTIONS.find((s) => s.value === id)?.label ?? id}</span>
                <span className="flex gap-1">
                  <Button type="button" variant="outline" size="sm" disabled={index === 0} onClick={() => { const next=[...value.sectionOrder]; [next[index - 1],next[index]]=[next[index],next[index - 1]]; update("sectionOrder", next); }}>↑</Button>
                  <Button type="button" variant="outline" size="sm" disabled={index === value.sectionOrder.length - 1} onClick={() => { const next=[...value.sectionOrder]; [next[index + 1],next[index]]=[next[index],next[index + 1]]; update("sectionOrder", next); }}>↓</Button>
                </span>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">Les sections absentes du modèle restent inactives. Blocs fixes (en-tête, client, tableau, totaux) restent en place.</p>
          </div>
        </details>

        <Card>
          <CardHeader><CardTitle>Unités personnalisées</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2"><Input placeholder="Ex. Plaque, Camion, Palette…" maxLength={40} value={unitName} onChange={(e) => setUnitName(e.target.value)} /><Button type="button" onClick={saveUnit}>Ajouter</Button></div>
            {units.length > 0 && <p className="text-xs text-muted-foreground">{units.join(", ")}</p>}
            <p className="text-xs text-muted-foreground">Les unités intégrées sont disponibles sur chaque ligne. Unité libre possible aussi. Unités enregistrées par entreprise.</p>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={preview}>Prévisualiser</Button>
          <Button type="button" onClick={save} loading={saving}>Enregistrer mes paramètres</Button>
          <Button type="button" variant="outline" onClick={reset}>Réinitialiser</Button>
          <Button type="button" variant="outline" onClick={downloadExample}>Télécharger un exemple PDF</Button>
        </div>
      </div>

      <aside id="document-preview" className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Aperçu en direct</p>
          <select className="rounded-md border bg-card px-2 py-1 text-xs" value={type} onChange={(e) => setType(e.target.value as DocumentType)}><option value="devis">Devis</option><option value="facture">Facture</option></select>
        </div>
        <ThemePreview theme={theme} company={company} type={type} customization={value} />
      </aside>
    </div>
  );
}

function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field label={label} htmlFor={`color-${label.toLowerCase().replace(/\W+/g, "-")}`}>
      <div className="flex items-center gap-2">
        <Input id={`color-${label.toLowerCase().replace(/\W+/g, "-")}`} type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-11 w-14 p-1" />
        <span className="font-mono text-xs uppercase text-muted-foreground">{value}</span>
      </div>
    </Field>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-[var(--primary)]" />{label}</label>;
}
