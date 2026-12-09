"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Download, Eye, EyeOff, LayoutTemplate, Loader2, MessageCircle, Save, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Segmented } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { LineItemsEditor, type LineInput } from "./line-items-editor";
import { AiDraftPanel } from "./ai-draft";
import { WhatsAppDialog } from "./whatsapp-dialog";
import { PdfCanvas } from "@/pdf/pdf-canvas";
import { usePdfBlob } from "@/pdf/use-pdf-blob";
import type { DocumentPdfProps } from "@/pdf/document-pdf";
import { activePalette, buildTheme } from "@/lib/brand";
import type { DocumentTemplateItem } from "@/lib/brand/templates";
import { TemplateLibrary } from "@/components/brand/template-library";
import { themeFor } from "@/lib/brand/settings";
import type { DocumentTheme } from "@/lib/brand/types";
import type { DocumentCustomization } from "@/lib/documents/customization";
import { computeTotals, meaningfulItems, validateDraft } from "@/lib/documents/calc";
import { DOCUMENT_LABEL, type DocumentDraft, type DocumentType, type LineItem } from "@/lib/documents/types";
import { UNIT_OPTIONS } from "@/lib/documents/units";
import { formatFCFA, parseAmountInput, parseQuantityInput, todayIso } from "@/lib/format";
import { normalizeTogoPhone } from "@/lib/phone";
import { canShareFiles, downloadBlob, pdfFileName, shareFile } from "@/lib/share";
import { buildWhatsAppMessage } from "@/lib/whatsapp";
import { useWorkspace } from "@/lib/workspace/workspace-context";
import { uid } from "@/lib/utils";
import { saveDocumentAction } from "@/app/(app)/actions";

const noopSubscribe = () => () => {};

const newLine = (): LineInput => ({ id: uid(), reference: "", description: "", details: "", qty: "1", unit: "u", price: "", discount: "" });

export interface ExistingDocument {
  id: string;
  numero: string;
  type: DocumentType;
  date: string;
  dueDate?: string | null;
  clientId: string | null;
  client: { name: string; phone: string; neighborhood: string };
  items: LineItem[];
  discount: number;
  notes: string;
  renderSettings?: { customization?: DocumentCustomization; theme?: DocumentTheme } | null;
}

export interface ClientOption {
  id: string;
  name: string;
  phone: string;
  neighborhood: string;
}

const toLineInput = (it: LineItem): LineInput => ({
  id: it.id || uid(),
  reference: it.reference ?? "",
  description: it.description,
  details: it.details ?? "",
  qty: String(it.quantity).replace(".", ","),
  unit: it.unit ?? "u",
  price: String(it.unitPrice),
  discount: it.lineDiscount ? String(it.lineDiscount) : "",
});

export function DocumentEditor({
  initialType,
  existing,
  clients = [],
  customUnits = [],
}: {
  initialType: DocumentType;
  existing?: ExistingDocument;
  clients?: ClientOption[];
  customUnits?: string[];
}) {
  const { company, brand, hydrated, documentSettings } = useWorkspace();
  const toast = useToast();
  const router = useRouter();

  const [docId, setDocId] = React.useState<string | null>(existing?.id ?? null);
  const [numero, setNumero] = React.useState<string | null>(existing?.numero ?? null);
  const [type, setType] = React.useState<DocumentType>(existing?.type ?? initialType);
  const [date, setDate] = React.useState(existing?.date ?? todayIso());
  const [dueDate, setDueDate] = React.useState(existing?.dueDate ?? "");
  const [clientId, setClientId] = React.useState<string | null>(existing?.clientId ?? null);
  const [client, setClient] = React.useState(existing?.client ?? { name: "", phone: "", neighborhood: "" });
  const [lines, setLines] = React.useState<LineInput[]>(() =>
    existing?.items.length ? existing.items.map(toLineInput) : [newLine()],
  );
  const [discountInput, setDiscountInput] = React.useState(existing?.discount ? String(existing.discount) : "");
  const [notes, setNotes] = React.useState(existing?.notes ?? "");
  const [saving, setSaving] = React.useState(false);
  const [showErrors, setShowErrors] = React.useState(false);
  const [previewOpen, setPreviewOpen] = React.useState(false); // mobile
  const [desktopPreview, setDesktopPreview] = React.useState(false);
  const [waOpen, setWaOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktopPreview(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // Capacité du navigateur : false au rendu serveur, valeur réelle côté client.
  const shareSupported = React.useSyncExternalStore(
    noopSubscribe,
    canShareFiles,
    () => false,
  );

  // --- Conversion saisie -> données métier
  const items: LineItem[] = React.useMemo(
    () =>
      lines.map((l) => ({
        id: l.id,
        reference: l.reference ?? "",
        description: l.description,
        details: l.details ?? "",
        quantity: parseQuantityInput(l.qty),
        unit: (l.unit ?? "").trim() || "u",
        unitPrice: parseAmountInput(l.price),
        lineDiscount: (l.discount ?? "").trim() ? parseAmountInput(l.discount ?? "") : 0,
      })),
    [lines],
  );
  const discount = parseAmountInput(discountInput);

  const draft: DocumentDraft = React.useMemo(
    () => ({ type, numero, date, dueDate: dueDate || null, client, items, discount: Number.isNaN(discount) ? -1 : discount, notes }),
    [type, numero, date, dueDate, client, items, discount, notes],
  );
  const totals = React.useMemo(() => computeTotals(items, Number.isNaN(discount) ? 0 : discount), [items, discount]);
  const lineTotals = React.useMemo(() => new Map(totals.lines.map((l) => [l.id, l.total])), [totals]);

  const allErrors = React.useMemo(() => {
    const e: Record<string, string | undefined> = { ...validateDraft(draft) };
    if (Number.isNaN(discount)) e.discount = "Montant invalide (chiffres uniquement).";
    if (client.phone.trim()) {
      const p = normalizeTogoPhone(client.phone);
      if (!p.ok) e["client.phone"] = p.error;
    }
    return e;
  }, [draft, discount, client.phone]);

  // Les erreurs de format (lettres dans un prix…) s'affichent tout de suite, les autres après une action.
  const visibleErrors = React.useMemo(() => {
    if (showErrors) return allErrors;
    const e: Record<string, string | undefined> = {};
    lines.forEach((l, i) => {
      if (l.qty.trim() && Number.isNaN(parseQuantityInput(l.qty))) e[`items.${i}.quantity`] = "Quantité invalide (ex. 2 ou 2,5).";
      if (l.price.trim() && Number.isNaN(parseAmountInput(l.price))) e[`items.${i}.unitPrice`] = "Prix invalide (chiffres uniquement).";
    });
    if (Number.isNaN(discount)) e.discount = allErrors.discount;
    return e;
  }, [showErrors, allErrors, lines, discount]);

  const isValid = Object.values(allErrors).every((v) => !v);
  const [overrideRender, setOverrideRender] = React.useState<{
    customization?: DocumentCustomization;
    theme?: DocumentTheme;
    styleId?: DocumentTemplateItem["styleId"];
    preset?: DocumentTemplateItem["preset"];
  } | null>(null);
  const [templatesOpen, setTemplatesOpen] = React.useState(false);
  const renderSnapshot = overrideRender ?? existing?.renderSettings ?? null;
  const activeCustomization = renderSnapshot?.customization ?? documentSettings;
  const theme = React.useMemo(() => renderSnapshot?.theme ?? themeFor(brand, type), [renderSnapshot, brand, type]);

  const applyTemplateToDoc = React.useCallback(
    (tpl: DocumentTemplateItem) => {
      const palette = activePalette(brand);
      const nextTheme = buildTheme(tpl.styleId, palette);
      const nextCustomization = tpl.preset ? { ...activeCustomization, ...tpl.preset } : activeCustomization;
      setOverrideRender({ theme: nextTheme, customization: nextCustomization, styleId: tpl.styleId, preset: tpl.preset });
      setTemplatesOpen(false);
    },
    [brand, activeCustomization],
  );

  // --- Aperçu PDF (même fichier que le téléchargement)
  const pdfProps: DocumentPdfProps | null = React.useMemo(() => {
    if (!hydrated) return null;
    const safeItems = meaningfulItems(items).map((it) => ({
      ...it,
      quantity: Number.isFinite(it.quantity) ? it.quantity : 0,
      unitPrice: Number.isFinite(it.unitPrice) ? it.unitPrice : 0,
    }));
    return {
      draft: { ...draft, items: safeItems, discount: totals.discount },
      company,
      theme,
      totals: computeTotals(safeItems, totals.discount),
      customization: activeCustomization,
    };
  }, [hydrated, items, draft, totals.discount, company, theme, activeCustomization]);
  // Ne rendre / re-rendre le PDF que si un aperçu est réellement visible.
  // Les téléchargements / partages génèrent toujours un PDF frais à la demande.
  const previewVisible = desktopPreview || previewOpen;
  const pdf = usePdfBlob(pdfProps, 600, previewVisible);

  // --- Actions
  const waMessage = buildWhatsAppMessage({
    companyName: company.name,
    clientName: client.name,
    type,
    numero,
    total: totals.total,
  });

  const fileName = pdfFileName(type, numero, client.name);
  const ensureValid = () => {
    setShowErrors(true);
    if (!isValid) {
      toast({ kind: "error", title: "Document incomplet", description: "Corrigez les champs signalés en rouge." });
      setPreviewOpen(false);
      return false;
    }
    return true;
  };

  const download = async () => {
    if (!ensureValid()) return;
    setBusy(true);
    try {
      downloadBlob(await pdf.getFreshBlob(), fileName);
      toast({ kind: "success", title: "PDF téléchargé", description: fileName });
    } catch {
      toast({ kind: "error", title: "Échec du téléchargement", description: "Réessayez dans un instant." });
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!ensureValid()) return;
    setBusy(true);
    try {
      const outcome = await shareFile(await pdf.getFreshBlob(), fileName, `${DOCUMENT_LABEL[type]} ${company.name}`, waMessage);
      if (outcome === "unsupported") {
        toast({ kind: "info", title: "Partage indisponible", description: "Utilisez « Télécharger le PDF »." });
      }
    } catch {
      toast({ kind: "error", title: "Le partage a échoué", description: "Téléchargez le PDF puis joignez-le." });
    } finally {
      setBusy(false);
    }
  };

  /** Enregistrement : le serveur revalide, recalcule et attribue le numéro. */
  const save = async () => {
    if (!ensureValid() || saving) return false;
    setSaving(true);
    try {
      const res = await saveDocumentAction({
        id: docId ?? undefined,
        type,
        date,
        dueDate: dueDate || null,
        clientId,
        client,
        items: meaningfulItems(items),
        discount: Number.isNaN(discount) ? 0 : discount,
        notes,
        renderStyle: overrideRender?.styleId,
        renderPreset: overrideRender?.preset,
      });
      if (!res.ok) {
        toast({ kind: "error", title: "Non enregistré", description: res.error });
        return false;
      }
      setNumero(res.numero);
      if (!docId) {
        setDocId(res.id);
        router.replace(`/documents/${res.id}`, { scroll: false });
      }
      toast({ kind: "success", title: `${DOCUMENT_LABEL[type]} ${res.numero} enregistré${type === "facture" ? "e" : ""}` });
      return true;
    } catch {
      toast({ kind: "error", title: "Connexion perdue", description: "Le document n'a pas été enregistré. Réessayez." });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const pickClient = (id: string) => {
    const c = clients.find((x) => x.id === id);
    setClientId(c?.id ?? null);
    if (c) setClient({ name: c.name, phone: c.phone, neighborhood: c.neighborhood });
  };

  /** Applique une proposition IA au brouillon local : l'utilisateur garde la main. */
  const applySuggestion = (s: import("@/lib/ai/types").DocumentSuggestion) => {
    if (s.items.length > 0) {
      setLines(
        s.items.map((it) => ({
          id: uid(),
          description: it.description,
          qty: String(it.quantity).replace(".", ","),
          price: String(it.unitPrice),
        })),
      );
    }
    setClient((c) => {
      const name = s.client.name || c.name;
      if (name !== c.name) setClientId(null);
      return {
        name,
        phone: s.client.phone || c.phone,
        neighborhood: s.client.neighborhood || c.neighborhood,
      };
    });
    if (s.discount > 0) setDiscountInput(String(s.discount));
    if (s.notes) setNotes(s.notes);
  };

  const openWhatsApp = () => {
    if (!ensureValid()) return;
    setWaOpen(true);
  };

  const updateLine = (id: string, patch: Partial<LineInput>) =>
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const removeLine = (id: string) =>
    setLines((ls) => (ls.length === 1 ? [newLine()] : ls.filter((l) => l.id !== id)));

  const profileIncomplete = hydrated && (!company.name.trim() || !company.phone.trim());

  const actions = (
    <div data-guide="document-actions" className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
      <Button data-guide="document-save-btn" className="flex-1" onClick={save} loading={saving}>
        <Save /> {docId ? "Enregistrer" : "Enregistrer et numéroter"}
      </Button>
      <Button className="flex-1" variant="whatsapp" onClick={openWhatsApp}>
        <MessageCircle /> Envoyer sur WhatsApp
      </Button>
      <Button className="flex-1" variant="outline" onClick={download} loading={busy}>
        <Download /> Télécharger le PDF
      </Button>
      {shareSupported && (
        <Button className="flex-1" variant="outline" onClick={share} disabled={busy}>
          <Share2 /> Partager
        </Button>
      )}
    </div>
  );

  const preview = (
    <div className="relative min-h-[300px] rounded-xl bg-[hsl(40_10%_88%)] p-3 sm:p-5">
      {pdf.status === "rendering" && (
        <span className="absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-card/90 px-2.5 py-1 text-xs font-medium shadow-sm">
          <Loader2 className="size-3.5 animate-spin" /> Mise à jour…
        </span>
      )}
      {!pdf.blob && pdf.status !== "error" && (
        <div className="mx-auto aspect-[210/297] w-full animate-pulse rounded-md bg-card/70" aria-label="Préparation de l'aperçu" />
      )}
      {pdf.error && <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{pdf.error}</p>}
      <PdfCanvas blob={pdf.blob} pageClassName="rounded-sm bg-white shadow-lift" />
    </div>
  );

  return (
    <div className="container max-w-[1400px] py-5 lg:py-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        {/* FORMULAIRE */}
        <form data-guide="document-form" className="space-y-5" onSubmit={(e) => e.preventDefault()} noValidate>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              {numero ? `${DOCUMENT_LABEL[type]} ${numero}` : type === "devis" ? "Nouveau devis" : "Nouvelle facture"}
            </h1>
            {!docId && (
            <div data-guide="document-type">
              <Segmented
                ariaLabel="Type de document"
                value={type}
                onChange={setType}
                options={[
                  { value: "devis", label: "Devis" },
                  { value: "facture", label: "Facture" },
                ]}
              />
            </div>
            )}
          </div>

          {profileIncomplete && (
            <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-sm">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-primary" />
              <p>
                Ajoutez le nom, le téléphone et le logo de votre entreprise pour qu&apos;ils apparaissent sur le document.{" "}
                <Link prefetch={false} href="/entreprise" className="font-semibold text-primary underline-offset-4 hover:underline">
                  Compléter mon entreprise
                </Link>
              </p>
            </div>
          )}

          {!docId && <AiDraftPanel type={type} onApply={applySuggestion} />}

          <Card data-guide="document-client">
            <CardHeader className="pb-3">
              <CardTitle>Client</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {clients.length > 0 && (
                <Field label="Client enregistré" htmlFor="client-pick" optional className="sm:col-span-2">
                  <select
                    id="client-pick"
                    value={clientId ?? ""}
                    onChange={(e) => pickClient(e.target.value)}
                    className="flex h-11 w-full rounded-lg border border-input bg-card px-3 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">— Saisir un nouveau client —</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.phone ? ` · ${c.phone}` : ""}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Nom du client" htmlFor="client-name" error={visibleErrors["client.name"]} className="sm:col-span-2">
                <Input
                  id="client-name"
                  data-guide="document-client-name"
                  autoComplete="off"
                  placeholder="Ex. Kossi Mensah"
                  value={client.name}
                  maxLength={120}
                  invalid={!!visibleErrors["client.name"]}
                  onChange={(e) => setClient((c) => ({ ...c, name: e.target.value }))}
                />
              </Field>
              <Field label="Téléphone" htmlFor="client-phone" optional error={visibleErrors["client.phone"]} hint="Pour l'envoi WhatsApp">
                <Input
                  id="client-phone"
                  type="tel"
                  inputMode="tel"
                  placeholder="90 12 34 56"
                  value={client.phone}
                  invalid={!!visibleErrors["client.phone"]}
                  onChange={(e) => setClient((c) => ({ ...c, phone: e.target.value }))}
                />
              </Field>
              <Field label="Quartier" htmlFor="client-hood" optional>
                <Input
                  id="client-hood"
                  placeholder="Ex. Bè, Adidogomé…"
                  value={client.neighborhood}
                  maxLength={120}
                  onChange={(e) => setClient((c) => ({ ...c, neighborhood: e.target.value }))}
                />
              </Field>
              <Field label="Date" htmlFor="doc-date" error={visibleErrors.date}>
                <Input id="doc-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              {type === "facture" && (
                <Field label="Date d'échéance" htmlFor="doc-due" optional>
                  <Input id="doc-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </Field>
              )}
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-foreground/80">Numéro</span>
                <p className="flex h-11 items-center rounded-lg border border-dashed px-3 text-sm text-muted-foreground">
                  {numero ?? <>Attribué à l&apos;enregistrement ({type === "devis" ? "DEV" : "FAC"}-…)</>}
                </p>
              </div>
            </CardContent>
          </Card>

          <section data-guide="document-lines" className="space-y-3" aria-labelledby="lines-title">
            <h2 id="lines-title" className="font-display text-base font-bold">
              Prestations et articles
            </h2>
            {visibleErrors.items && <p className="text-sm font-medium text-destructive">{visibleErrors.items}</p>}
            <LineItemsEditor
              lines={lines}
              lineTotals={lineTotals}
              errors={visibleErrors}
              onChange={updateLine}
              onAdd={() => setLines((ls) => [...ls, newLine()])}
              onRemove={removeLine}
              unitOptions={[
                ...UNIT_OPTIONS.map((u) => ({ value: u.value, label: `${u.label} · ${u.category}` })),
                ...customUnits
                  .filter((name) => !UNIT_OPTIONS.some((u) => u.value.toLowerCase() === name.toLowerCase() || u.label.toLowerCase() === name.toLowerCase()))
                  .map((name) => ({ value: name, label: name })),
              ]}
            />
          </section>

          <Card>
            <CardContent className="space-y-4 pt-4 sm:pt-5">
              <Field label="Remise (FCFA)" htmlFor="discount" optional error={visibleErrors.discount}>
                <Input
                  id="discount"
                  inputMode="numeric"
                  placeholder="0"
                  className="tabular text-right"
                  value={discountInput}
                  invalid={!!visibleErrors.discount}
                  onChange={(e) => setDiscountInput(e.target.value)}
                />
              </Field>
              <dl className="space-y-1.5 rounded-xl bg-secondary/60 p-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Sous-total</dt>
                  <dd className="tabular font-semibold">{formatFCFA(totals.subtotal)}</dd>
                </div>
                {totals.discount > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Remise</dt>
                    <dd className="tabular font-semibold">-{formatFCFA(totals.discount)}</dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between border-t pt-2">
                  <dt className="font-bold">Total</dt>
                  <dd className="tabular font-display text-xl font-extrabold text-primary">{formatFCFA(totals.total)}</dd>
                </div>
              </dl>
              <Field label="Notes" htmlFor="notes" optional error={visibleErrors.notes} hint="Ex. délai de réalisation, conditions de paiement…">
                <Textarea id="notes" value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />
              </Field>
            </CardContent>
          </Card>

          <div className="hidden lg:block">{actions}</div>
        </form>

        {/* APERÇU — ordinateur */}
        <aside className="hidden lg:block" aria-label="Aperçu du document">
          <div className="sticky top-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Aperçu PDF</p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setTemplatesOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <LayoutTemplate className="size-3.5" /> Changer de modèle
                </button>
                <Link prefetch={false} href="/entreprise/design" className="text-xs font-semibold text-muted-foreground hover:text-primary hover:underline">
                  Style : {theme.name}
                </Link>
              </div>
            </div>
            <div className="max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-xl">{preview}</div>
          </div>
        </aside>
      </div>

      {/* Barre d'actions — mobile */}
      <div className="fixed inset-x-0 bottom-[68px] z-30 border-t bg-card/95 px-4 py-2.5 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-muted-foreground">Total</p>
            <p className="tabular truncate font-display text-lg font-extrabold leading-tight">{formatFCFA(totals.total)}</p>
          </div>
          <Button data-guide="document-save-btn" size="sm" onClick={save} loading={saving} aria-label={docId ? "Enregistrer" : "Enregistrer et numéroter"}>
            <Save />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setPreviewOpen(true)} aria-expanded={previewOpen}>
            <Eye /> Aperçu
          </Button>
          <Button variant="whatsapp" size="sm" onClick={openWhatsApp} aria-label="Envoyer sur WhatsApp">
            <MessageCircle /> Envoyer
          </Button>
        </div>
      </div>
      <div className="h-20 lg:hidden" aria-hidden />

      {/* Aperçu plein écran — mobile */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-background lg:hidden" role="dialog" aria-modal="true" aria-label="Aperçu du document">
          <div className="flex h-14 items-center justify-between border-b px-4">
            <p className="font-display font-bold">Aperçu · {theme.name}</p>
            <Button variant="ghost" size="sm" onClick={() => setPreviewOpen(false)}>
              <EyeOff /> Masquer
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto p-3">{preview}</div>
          <div className="safe-bottom border-t bg-card p-3">{actions}</div>
        </div>
      )}

      <WhatsAppDialog
        open={waOpen}
        onOpenChange={setWaOpen}
        initialPhone={client.phone}
        initialMessage={waMessage}
        canShare={shareSupported}
        onDownload={download}
        onShare={share}
        busy={busy}
      />

      {templatesOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Modèles de documents"
          onClick={() => setTemplatesOpen(false)}
        >
          <div
            className="flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b bg-card px-5 py-3.5">
              <div>
                <h2 className="font-display text-lg font-bold">Modèles de documents</h2>
                <p className="text-xs text-muted-foreground">Vos lignes, prix et client sont conservés lors du changement de modèle.</p>
              </div>
              <button type="button" onClick={() => setTemplatesOpen(false)} className="rounded-lg p-1.5 hover:bg-secondary" aria-label="Fermer">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <TemplateLibrary initialType={type} onSelectTemplate={applyTemplateToDoc} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
