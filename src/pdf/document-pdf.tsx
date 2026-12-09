/**
 * Document PDF (devis / facture) — @react-pdf/renderer.
 *
 * Ce composant est l'UNIQUE source du rendu : l'aperçu à l'écran affiche
 * exactement le même fichier PDF que celui qui est téléchargé.
 * Toutes les couleurs et polices proviennent de `theme` (Smart Brand Design).
 */
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { DocumentTheme } from "@/lib/brand/types";
import type { CompanyInfo, DocumentDraft, Totals } from "@/lib/documents/types";
import type { DocumentCustomization } from "@/lib/documents/customization";
import { DOCUMENT_LABEL } from "@/lib/documents/types";
import { formatAmount, formatDateLong, formatFCFA, formatQuantity } from "@/lib/format";
import { amountInWordsFCFA } from "@/lib/amount-in-words";
import { normalizeTogoPhone } from "@/lib/phone";
import { unitDisplay } from "@/lib/documents/units";

export interface DocumentPdfProps {
  draft: DocumentDraft;
  company: CompanyInfo;
  theme: DocumentTheme;
  totals: Totals;
  customization?: DocumentCustomization;
}

const displayPhone = (raw: string) => {
  const p = normalizeTogoPhone(raw);
  return p.ok ? p.display : raw;
};

function makeStyles(t: DocumentTheme, c?: DocumentCustomization) {
  const p = t.palette;
  const pad = t.pagePadding;
  return StyleSheet.create({
    page: {
      backgroundColor: p.background,
      color: p.text,
      fontFamily: t.fonts.body,
      fontSize: c?.bodyFontSize ?? 9.5,
      lineHeight: 1.4,
      paddingTop: pad,
      paddingHorizontal: pad,
      paddingBottom: pad + 38,
    },
    // --- En-têtes
    band: {
      marginTop: -pad,
      marginHorizontal: -pad,
      paddingHorizontal: pad,
      paddingTop: pad - 6,
      paddingBottom: 20,
      backgroundColor: p.primaryFill,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    bandLogoBox: { backgroundColor: p.background, borderRadius: 8, padding: 6, marginRight: 12 },
    accentBar: t.accentBar
      ? { height: t.accentBar.height, backgroundColor: t.accentBar.color, marginHorizontal: t.header === "band" ? -pad : 0 }
      : {},
    row: { flexDirection: "row" },
    headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 },
    companyBlock: { flexDirection: "row", alignItems: "center", flex: 1, maxWidth: "62%", minWidth: 0, paddingRight: 10 },
    companyTextWrap: { flex: 1, minWidth: 0 },
    logo: { maxWidth: 90, maxHeight: 64, objectFit: "contain" },
    companyName: { fontFamily: t.fonts.headingBold, fontSize: 14, lineHeight: 1.3, marginBottom: 2 },
    slogan: { fontSize: 8.5, lineHeight: 1.35, marginTop: 2, flexShrink: 1, minWidth: 0, maxWidth: "100%" },
    contact: { fontSize: 8.5, lineHeight: 1.35, marginTop: 2, flexShrink: 1, minWidth: 0, maxWidth: "100%" },
    titleBlock: { alignItems: "flex-end", maxWidth: "38%", flexShrink: 1 },
    title: {
      fontFamily: t.fonts.heading,
      fontSize: c?.titleSize ?? t.title.size,
      lineHeight: 1.25,
      marginBottom: 6,
      letterSpacing: t.title.letterSpacing,
      color: t.title.color,
    },
    metaLine: { fontSize: 9, lineHeight: 1.35, marginTop: 2 },
    draftTag: { fontSize: 8, marginTop: 4, paddingVertical: 2, paddingHorizontal: 6, borderWidth: 0.75, borderRadius: 3 },
    minimalHeader: { alignItems: "center", marginBottom: 8 },
    splitBox: {
      backgroundColor: p.primaryFill,
      borderRadius: 8,
      paddingVertical: 10,
      paddingHorizontal: 14,
      alignItems: "flex-end",
      maxWidth: "38%",
      flexShrink: 1,
    },
    stampBox: {
      borderWidth: 1.5,
      borderColor: p.primaryText,
      borderRadius: 2,
      paddingVertical: 8,
      paddingHorizontal: 12,
      alignItems: "flex-end",
      maxWidth: "38%",
      flexShrink: 1,
    },
    masthead: { alignItems: "center", marginBottom: 2 },
    duoRow: { flexDirection: "row", gap: 10, marginBottom: 8 },
    duoCompany: {
      flex: 1,
      minWidth: 0,
      backgroundColor: p.primaryFill,
      borderRadius: 6,
      padding: 12,
    },
    duoTitle: {
      width: "38%",
      flexShrink: 1,
      minWidth: 0,
      borderWidth: 1,
      borderColor: p.boxBorder,
      borderRadius: 6,
      padding: 12,
      alignItems: "flex-end",
    },
    duoLogoBox: { alignSelf: "flex-start", backgroundColor: p.background, borderRadius: 4, padding: 4, marginBottom: 8 },
    blueprint: { borderWidth: 1.25, borderColor: p.primaryText, padding: 12, marginBottom: 2 },
    hairline: { height: 0.5, backgroundColor: t.table.headerBorder, marginVertical: 14 },
    // --- Encadrés
    boxes: { flexDirection: "row", marginTop: t.sectionGap, marginBottom: t.sectionGap },
    box: {
      padding: 10,
      borderRadius: t.box.radius,
      borderWidth: t.box.borderWidth,
      borderColor: t.box.border,
      backgroundColor: t.box.bg ?? p.background,
    },
    boxLabel: { fontFamily: t.fonts.bodyBold, fontSize: 7.5, lineHeight: 1.3, letterSpacing: 0.8, color: t.box.labelColor, marginBottom: 6 },
    boxStrong: { fontFamily: t.fonts.bodyBold, fontSize: 11 },
    // --- Tableau
    thead: {
      flexDirection: "row",
      backgroundColor: t.table.headerBg ?? p.background,
      borderBottomWidth: t.table.headerBg ? 0 : 0.75,
      borderTopWidth: t.table.headerBg ? 0 : 0.75,
      borderColor: t.table.headerBorder,
      borderRadius: t.header === "band" ? 4 : 0,
    },
    th: { fontFamily: t.fonts.bodyBold, fontSize: 8, color: t.table.headerText, letterSpacing: 0.4 },
    tr: { flexDirection: "row", alignItems: "flex-start", borderBottomWidth: t.table.borderWidth || 0.5, borderColor: t.table.rowBorder },
    tdCell: { paddingVertical: 6, paddingHorizontal: 5, minHeight: 14 },
    thCell: { paddingVertical: 7, paddingHorizontal: 5 },
    cDesc: { flex: 1, minWidth: 0 },
    cQty: { width: 52, textAlign: "right" },
    cPrice: { width: 82, textAlign: "right" },
    cTotal: { width: 90, textAlign: "right" },
    // --- Totaux
    totalsWrap: { flexDirection: "row", justifyContent: "space-between", marginTop: 14 },
    words: { flex: 1, minWidth: 0, paddingRight: 18, fontSize: 8.5, color: p.textMuted },
    totals: { width: 245, flexShrink: 0 },
    totalLine: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3, paddingHorizontal: 8 },
    grand: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 6,
      paddingVertical: t.total.variant === "lines" ? 8 : 10,
      paddingHorizontal: 10,
      backgroundColor: t.total.bg ?? p.background,
      borderRadius: t.total.variant === "block" ? 6 : t.total.variant === "filled" ? 2 : 0,
      borderTopWidth: t.total.variant === "lines" ? 0.75 : 0,
      borderBottomWidth: t.total.variant === "lines" ? 0.75 : 0,
      borderColor: t.total.rule,
    },
    grandLabel: { fontFamily: t.fonts.bodyBold, fontSize: 10, color: t.total.label, letterSpacing: 0.6, flexShrink: 1, paddingRight: 8 },
    grandValue: { fontFamily: t.fonts.headingBold, fontSize: t.total.variant === "block" ? 15 : 13, color: t.total.text, flexShrink: 0 },
    // --- Bas de document
    section: { marginTop: t.sectionGap },
    footer: {
      position: "absolute",
      left: pad,
      right: pad,
      bottom: pad / 2 + 4,
      flexDirection: "row",
      justifyContent: "space-between",
      fontSize: 7.5,
      color: p.textMuted,
      borderTopWidth: 0.5,
      borderColor: p.border,
      paddingTop: 6,
    },
  });
}

function applyCustomization(theme: DocumentTheme, c?: DocumentCustomization): DocumentTheme {
  if (!c) return theme;
  const heading = c.fontFamily === "Times-Roman" ? "Times-Roman" : c.fontFamily === "Courier" ? "Courier" : "Helvetica";
  const headingBold = c.fontFamily === "Times-Roman" ? "Times-Bold" : c.fontFamily === "Courier" ? "Courier-Bold" : "Helvetica-Bold";
  return {
    ...theme,
    fonts: { heading, headingBold, body: heading, bodyBold: headingBold },
    title: { ...theme.title, size: c.titleSize },
    pagePadding: c.margins,
    sectionGap: c.spacing,
    table:
      c.itemsTable === "striped"
        ? { ...theme.table, rowAltBg: theme.palette.boxBg }
        : c.itemsTable === "bordered"
          ? { ...theme.table, borderWidth: Math.max(0.75, theme.table.borderWidth), rowBorder: theme.palette.border, headerBorder: theme.palette.border }
          : theme.table,
  };
}

type PdfStyles = ReturnType<typeof makeStyles>;

function PdfMeta({
  s,
  effectiveTheme,
  draft,
  color,
  align = "right",
}: {
  s: PdfStyles;
  effectiveTheme: DocumentTheme;
  draft: DocumentDraft;
  color: string;
  align?: "right" | "center" | "left";
}) {
  return (
    <View style={{ marginTop: 4, alignItems: align === "right" ? "flex-end" : align === "center" ? "center" : "flex-start" }}>
      {draft.numero ? (
        <Text style={[s.metaLine, { color, fontFamily: effectiveTheme.fonts.bodyBold }]}>N° {draft.numero}</Text>
      ) : (
        <Text style={[s.draftTag, { color, borderColor: color }]}>BROUILLON · numéro attribué à l&apos;enregistrement</Text>
      )}
      <Text style={[s.metaLine, { color }]}>Date : {formatDateLong(draft.date)}</Text>
      {draft.dueDate ? <Text style={[s.metaLine, { color }]}>Échéance : {formatDateLong(draft.dueDate)}</Text> : null}
    </View>
  );
}

function PdfLogo({ s, logoUrl, logoSize }: { s: PdfStyles; logoUrl: string | null | undefined; logoSize: number }) {
  if (!logoUrl) return null;
  return <Image src={logoUrl} style={[s.logo, { maxWidth: logoSize, maxHeight: logoSize * 0.72 }]} />;
}

export function DocumentPdf({ draft, company, theme, totals, customization }: DocumentPdfProps) {
  const effectiveTheme = applyCustomization(theme, customization);
  const s = makeStyles(effectiveTheme, customization);
  const p = effectiveTheme.palette;
  const label = DOCUMENT_LABEL[draft.type];
  const titleText =
    customization?.documentTitle?.trim() || (effectiveTheme.title.uppercase ? label.toUpperCase() : label);
  const companyName = company.name.trim() || "Votre entreprise";
  const showLogo = customization ? customization.showLogo && customization.blocks.logo : true;
  const showCompany = customization ? customization.showCompany && customization.blocks.companyHeader : true;
  const showClient = customization ? customization.showClient && customization.blocks.client : true;
  const showDocumentInfo = customization ? customization.showDocumentInfo && customization.blocks.documentInfo : true;
  const logoSize = customization?.logoSize ?? 90;
  const logoPosition = customization?.logoPosition ?? "left";
  const logoMargin = logoPosition === "right" ? { marginLeft: 10 } : { marginRight: 10 };
  const companyFlexDir = logoPosition === "right" ? ("row-reverse" as const) : ("row" as const);
  const blocks = customization?.blocks;
  const showReference = blocks?.reference ?? false;
  const showDescription = blocks?.description ?? true;
  const showDetails = blocks?.details ?? false;
  const showQuantity = blocks?.quantity ?? true;
  const showUnit = blocks?.unit ?? true;
  const showUnitPrice = blocks?.unitPrice ?? true;
  const showLineDiscount = blocks?.discount ?? false;
  const showLineTotal = blocks?.totalColumn ?? true;
  const showItems = blocks?.items ?? true;
  const dynamicPageFooter = !company.slogan?.trim() || company.slogan.trim().length <= 120;
  const visibleColumnCount = [showReference, showDescription, showDetails, showQuantity, showUnit, showUnitPrice, showLineDiscount, showLineTotal].filter(Boolean).length;
  const tableScale = visibleColumnCount > 7 ? 0.72 : visibleColumnCount > 5 ? 0.85 : 1;
  const tableFontSize = visibleColumnCount > 6 ? 8 : Math.min(customization?.bodyFontSize ?? 9.5, 9.5);
  const w = (n: number, min = 36) => Math.max(min, Math.round(n * tableScale));
  const showSubtotal = blocks?.subtotal ?? true;
  const showDiscounts = blocks?.discounts ?? true;
  const showTotal = blocks?.total ?? true;
  const totalById = new Map(totals.lines.map((l) => [l.id, l.total]));
  const contactParts = [company.phone && displayPhone(company.phone), [company.neighborhood, company.city].filter(Boolean).join(", ")].filter(Boolean);

  return (
    <Document title={`${label} ${draft.numero ?? "brouillon"} — ${companyName}`} author={companyName} creator="FACTURE PRO" producer="FACTURE PRO" language="fr">
      <Page size="A4" style={s.page}>
        {/* EN-TÊTE */}
        {effectiveTheme.header === "band" && (
          <>
            <View style={[s.band, { flexDirection: customization?.companyPosition === "right" ? "row-reverse" : "row" }]}>
              <View style={[s.companyBlock, { flexDirection: companyFlexDir }]}>
                {showLogo && company.logoUrl && (
                  <View style={[s.bandLogoBox, logoMargin]}>
                    <Image src={company.logoUrl} style={{ maxWidth: logoSize * 0.78, maxHeight: logoSize * 0.54, objectFit: "contain" }} />
                  </View>
                )}
                <View style={s.companyTextWrap}>
                  <Text style={[s.companyName, { color: p.onPrimary }]}>{showCompany ? companyName : ""}</Text>
                  {showCompany && company.slogan ? <Text style={[s.slogan, { color: p.onPrimary }]}>{company.slogan}</Text> : null}
                  {showCompany && contactParts.length > 0 && <Text style={[s.contact, { color: p.onPrimary }]}>{contactParts.join("  ·  ")}</Text>}
                </View>
              </View>
              <View style={[s.titleBlock, { alignItems: customization?.documentInfoPosition === "left" ? "flex-start" : "flex-end" }]}>
                <Text style={s.title}>{titleText}</Text>
                {showDocumentInfo && <PdfMeta s={s} effectiveTheme={effectiveTheme} draft={draft} color={p.onPrimary} align={customization?.documentInfoPosition === "left" ? "left" : "right"} />}
              </View>
            </View>
            {effectiveTheme.accentBar && <View style={s.accentBar} />}
          </>
        )}

        {effectiveTheme.header === "structured" && (
          <>
            <View style={[s.headerRow, { flexDirection: customization?.companyPosition === "right" ? "row-reverse" : "row" }]}>
              <View style={[s.companyBlock, { flexDirection: companyFlexDir }]}>
                {showLogo && company.logoUrl && (
                  <View style={logoMargin}>
                    <PdfLogo s={s} logoUrl={showLogo ? company.logoUrl : null} logoSize={logoSize} />
                  </View>
                )}
                <View style={s.companyTextWrap}>
                  <Text style={[s.companyName, { color: p.text }]}>{showCompany ? companyName : ""}</Text>
                  {showCompany ? contactParts.map((c) => (
                    <Text key={c} style={[s.contact, { color: p.textMuted }]}>
                      {c}
                    </Text>
                  )) : null}
                </View>
              </View>
              <View style={[s.titleBlock, { alignItems: customization?.documentInfoPosition === "left" ? "flex-start" : "flex-end" }]}>
                <Text style={s.title}>{titleText}</Text>
                {showDocumentInfo && <PdfMeta s={s} effectiveTheme={effectiveTheme} draft={draft} color={p.text} align={customization?.documentInfoPosition === "left" ? "left" : "right"} />}
              </View>
            </View>
            {showCompany && company.slogan ? (
              <View style={{ marginBottom: 8 }}>
                <Text style={[s.slogan, { color: p.textMuted }]}>{company.slogan}</Text>
              </View>
            ) : null}
            {effectiveTheme.accentBar && <View style={s.accentBar} />}
          </>
        )}

        {effectiveTheme.header === "split" && (
          <>
            <View style={[s.headerRow, { flexDirection: customization?.companyPosition === "right" ? "row-reverse" : "row" }]}>
              <View style={[s.companyBlock, { flexDirection: companyFlexDir }]}>
                {showLogo && company.logoUrl && (
                  <View style={logoMargin}>
                    <PdfLogo s={s} logoUrl={showLogo ? company.logoUrl : null} logoSize={logoSize} />
                  </View>
                )}
                <View style={s.companyTextWrap}>
                  <Text style={[s.companyName, { color: p.text }]}>{showCompany ? companyName : ""}</Text>
                  {showCompany && company.slogan ? <Text style={[s.slogan, { color: p.textMuted }]}>{company.slogan}</Text> : null}
                  {showCompany ? contactParts.map((c) => (
                    <Text key={c} style={[s.contact, { color: p.textMuted }]}>
                      {c}
                    </Text>
                  )) : null}
                </View>
              </View>
              <View style={s.splitBox}>
                <Text style={[s.title, { color: p.onPrimary }]}>{titleText}</Text>
                {showDocumentInfo && <PdfMeta s={s} effectiveTheme={effectiveTheme} draft={draft} color={p.onPrimary} align={customization?.documentInfoPosition === "left" ? "left" : "right"} />}
              </View>
            </View>
            {effectiveTheme.accentBar && <View style={s.accentBar} />}
          </>
        )}

        {effectiveTheme.header === "stamp" && (
          <>
            <View style={[s.headerRow, { flexDirection: customization?.companyPosition === "right" ? "row-reverse" : "row" }]}>
              <View style={[s.companyBlock, { flexDirection: companyFlexDir }]}>
                {showLogo && company.logoUrl && (
                  <View style={logoMargin}>
                    <PdfLogo s={s} logoUrl={showLogo ? company.logoUrl : null} logoSize={logoSize} />
                  </View>
                )}
                <View style={s.companyTextWrap}>
                  <Text style={[s.companyName, { color: p.text }]}>{showCompany ? companyName : ""}</Text>
                  {showCompany && company.slogan ? <Text style={[s.slogan, { color: p.textMuted }]}>{company.slogan}</Text> : null}
                  {showCompany ? contactParts.map((c) => (
                    <Text key={c} style={[s.contact, { color: p.textMuted }]}>
                      {c}
                    </Text>
                  )) : null}
                </View>
              </View>
              <View style={s.stampBox}>
                <Text style={s.title}>{titleText}</Text>
                {showDocumentInfo && <PdfMeta s={s} effectiveTheme={effectiveTheme} draft={draft} color={p.textMuted} align={customization?.documentInfoPosition === "left" ? "left" : "right"} />}
              </View>
            </View>
            {effectiveTheme.accentBar && <View style={s.accentBar} />}
          </>
        )}

        {effectiveTheme.header === "minimal" && (
          <>
            {showCompany && company.slogan ? (
              <View style={{ marginBottom: 8, width: "100%" }}>
                <Text style={[s.slogan, { color: p.textMuted, fontFamily: "Helvetica-Oblique", maxWidth: "100%", textAlign: "center" }]}>{company.slogan}</Text>
              </View>
            ) : null}
            <View style={s.minimalHeader}>
            {showLogo && company.logoUrl && (
              <View style={{ marginBottom: 10 }}>
                <PdfLogo s={s} logoUrl={showLogo ? company.logoUrl : null} logoSize={logoSize} />
              </View>
            )}
            <Text style={{ fontFamily: effectiveTheme.fonts.heading, fontSize: 16, letterSpacing: 1.5, color: p.text }}>{showCompany ? companyName : ""}</Text>

            {showCompany && contactParts.length > 0 && <Text style={[s.contact, { color: p.textMuted }]}>{contactParts.join("   ·   ")}</Text>}

            <View style={[s.hairline, { alignSelf: "stretch" }]} />
            <Text style={s.title}>{titleText}</Text>
            <View style={{ marginTop: 4 }}>
              {showDocumentInfo && <PdfMeta s={s} effectiveTheme={effectiveTheme} draft={draft} color={p.textMuted} align={customization?.documentInfoPosition === "left" ? "left" : "center"} />}
            </View>
          </View>
          </>
        )}

        {/* EN-TÊTE — variantes structurées originales */}
        {effectiveTheme.header === "masthead" && (
          <>
            <View style={s.masthead}>
              {showLogo && company.logoUrl && (
                <View style={{ marginBottom: 8 }}>
                  <PdfLogo s={s} logoUrl={showLogo ? company.logoUrl : null} logoSize={logoSize} />
                </View>
              )}
              <Text style={{ fontFamily: effectiveTheme.fonts.headingBold, fontSize: 18, color: p.text, textAlign: "center", maxWidth: "100%" }}>
                {showCompany ? companyName : ""}
              </Text>
              {showCompany && contactParts.length > 0 && (
                <Text style={[s.contact, { color: p.textMuted, textAlign: "center", maxWidth: "100%" }]}>
                  {contactParts.join("   ·   ")}
                </Text>
              )}
            </View>
            {showCompany && company.slogan ? (
              <Text style={[s.slogan, { color: p.textMuted, textAlign: "center", maxWidth: "100%" }]}>{company.slogan}</Text>
            ) : null}
            <View style={s.hairline} />
            <View style={{ alignItems: "center", marginBottom: 6 }}>
              <Text style={s.title}>{titleText}</Text>
              {showDocumentInfo && <PdfMeta s={s} effectiveTheme={effectiveTheme} draft={draft} color={p.textMuted} align="center" />}
            </View>
            {effectiveTheme.accentBar && <View style={s.accentBar} />}
          </>
        )}

        {effectiveTheme.header === "duo" && (
          <>
            <View style={[s.duoRow, { flexDirection: customization?.companyPosition === "right" ? "row-reverse" : "row" }]}>
              <View style={s.duoCompany}>
                {showLogo && company.logoUrl && (
                  <View style={s.duoLogoBox}>
                    <Image src={company.logoUrl} style={{ maxWidth: logoSize * 0.7, maxHeight: logoSize * 0.48, objectFit: "contain" }} />
                  </View>
                )}
                <Text style={[s.companyName, { color: p.onPrimary }]}>{showCompany ? companyName : ""}</Text>
                {showCompany
                  ? contactParts.map((c) => (
                      <Text key={c} style={[s.contact, { color: p.onPrimary }]}>
                        {c}
                      </Text>
                    ))
                  : null}
              </View>
              <View style={s.duoTitle}>
                <Text style={s.title}>{titleText}</Text>
                {showDocumentInfo && <PdfMeta s={s} effectiveTheme={effectiveTheme} draft={draft} color={p.textMuted} align="right" />}
              </View>
            </View>
            {showCompany && company.slogan ? (
              <Text style={[s.slogan, { color: p.textMuted, maxWidth: "100%" }]}>{company.slogan}</Text>
            ) : null}
            {effectiveTheme.accentBar && <View style={s.accentBar} />}
          </>
        )}

        {effectiveTheme.header === "blueprint" && (
          <>
            <View style={s.blueprint}>
              <View style={[s.headerRow, { flexDirection: customization?.companyPosition === "right" ? "row-reverse" : "row", marginBottom: 0 }]}>
                <View style={[s.companyBlock, { flexDirection: companyFlexDir }]}>
                  {showLogo && company.logoUrl && (
                    <View style={logoMargin}>
                      <PdfLogo s={s} logoUrl={showLogo ? company.logoUrl : null} logoSize={logoSize} />
                    </View>
                  )}
                  <View style={s.companyTextWrap}>
                    <Text style={[s.companyName, { color: p.text }]}>{showCompany ? companyName : ""}</Text>
                    {showCompany && company.slogan ? <Text style={[s.slogan, { color: p.textMuted }]}>{company.slogan}</Text> : null}
                    {showCompany
                      ? contactParts.map((c) => (
                          <Text key={c} style={[s.contact, { color: p.textMuted }]}>
                            {c}
                          </Text>
                        ))
                      : null}
                  </View>
                </View>
                <View style={[s.titleBlock, { alignItems: customization?.documentInfoPosition === "left" ? "flex-start" : "flex-end" }]}>
                  <Text style={s.title}>{titleText}</Text>
                  {showDocumentInfo && <PdfMeta s={s} effectiveTheme={effectiveTheme} draft={draft} color={p.textMuted} align={customization?.documentInfoPosition === "left" ? "left" : "right"} />}
                </View>
              </View>
            </View>
            {effectiveTheme.accentBar && <View style={s.accentBar} />}
          </>
        )}

        {/* CLIENT */}
        {showClient && (
          <View
            style={[
              s.boxes,
              { justifyContent: customization?.clientPosition === "right" ? "flex-end" : "flex-start" },
            ]}
          >
            <View style={[s.box, customization?.clientPosition === "full" || !customization ? { flex: 1 } : { width: "58%" }]}>
              <Text style={s.boxLabel}>{customization?.clientLabel?.trim() || (draft.type === "devis" ? "Devis établi pour" : "Facturé à")}</Text>
              <Text style={s.boxStrong}>{draft.client.name.trim() || "—"}</Text>
              {draft.client.phone ? <Text style={{ color: p.textMuted }}>{displayPhone(draft.client.phone)}</Text> : null}
              {draft.client.neighborhood ? <Text style={{ color: p.textMuted }}>{draft.client.neighborhood}</Text> : null}
            </View>
          </View>
        )}

        {/* TABLEAU */}
        {showItems && (
          <>
            <View style={s.thead}>
              {showReference && (
                <View style={[s.thCell, { width: w(54, 42), flexShrink: 0 }]}>
                  <Text style={s.th}>Réf.</Text>
                </View>
              )}
              {(showDescription || (!showDetails && !showDescription)) && (
                <View style={[s.thCell, s.cDesc]}>
                  <Text style={s.th}>{customization?.itemsLabel?.trim() || "Désignation"}</Text>
                </View>
              )}
              {showDetails && (
                <View style={[s.thCell, s.cDesc]}>
                  <Text style={s.th}>Description</Text>
                </View>
              )}
              {showQuantity && (
                <View style={[s.thCell, { width: w(44, 34), flexShrink: 0 }]}>
                  <Text style={[s.th, { textAlign: "right" }]}>Qté</Text>
                </View>
              )}
              {showUnit && (
                <View style={[s.thCell, { width: w(44, 34), flexShrink: 0 }]}>
                  <Text style={s.th}>Unité</Text>
                </View>
              )}
              {showUnitPrice && (
                <View style={[s.thCell, { width: w(68, 52), flexShrink: 0 }]}>
                  <Text style={[s.th, { textAlign: "right" }]}>Prix unit.</Text>
                </View>
              )}
              {showLineDiscount && (
                <View style={[s.thCell, { width: w(54, 44), flexShrink: 0 }]}>
                  <Text style={[s.th, { textAlign: "right" }]}>Remise</Text>
                </View>
              )}
              {showLineTotal && (
                <View style={[s.thCell, { width: w(76, 58), flexShrink: 0 }]}>
                  <Text style={[s.th, { textAlign: "right" }]}>Total</Text>
                </View>
              )}
            </View>
            {draft.items.map((it, i) => (
              <View
                key={it.id}
                wrap={false}
                style={[s.tr, effectiveTheme.table.rowAltBg && i % 2 === 1 ? { backgroundColor: effectiveTheme.table.rowAltBg } : {}]}
              >
                {showReference && (
                  <View style={[s.tdCell, { width: w(54, 42), flexShrink: 0 }]}>
                    <Text style={{ fontSize: tableFontSize }}>{it.reference ?? ""}</Text>
                  </View>
                )}
                {(showDescription || (!showDetails && !showDescription)) && (
                  <View style={[s.tdCell, s.cDesc]}>
                    <Text style={{ fontSize: tableFontSize }}>{showDescription ? it.description : ""}</Text>
                  </View>
                )}
                {showDetails && (
                  <View style={[s.tdCell, s.cDesc]}>
                    <Text style={{ fontSize: tableFontSize }}>{it.details ?? ""}</Text>
                  </View>
                )}
                {showQuantity && (
                  <View style={[s.tdCell, { width: w(44, 34), flexShrink: 0 }]}>
                    <Text style={{ fontSize: tableFontSize, textAlign: "right" }}>{formatQuantity(it.quantity)}</Text>
                  </View>
                )}
                {showUnit && (
                  <View style={[s.tdCell, { width: w(44, 34), flexShrink: 0 }]}>
                    <Text style={{ fontSize: tableFontSize }}>{unitDisplay(it.unit)}</Text>
                  </View>
                )}
                {showUnitPrice && (
                  <View style={[s.tdCell, { width: w(68, 52), flexShrink: 0 }]}>
                    <Text style={{ fontSize: tableFontSize, textAlign: "right" }}>{formatAmount(it.unitPrice)}</Text>
                  </View>
                )}
                {showLineDiscount && (
                  <View style={[s.tdCell, { width: w(54, 44), flexShrink: 0 }]}>
                    <Text style={{ fontSize: tableFontSize, textAlign: "right" }}>{formatAmount(it.lineDiscount ?? 0)}</Text>
                  </View>
                )}
                {showLineTotal && (
                  <View style={[s.tdCell, { width: w(76, 58), flexShrink: 0 }]}>
                    <Text style={{ fontSize: tableFontSize, textAlign: "right", fontFamily: effectiveTheme.fonts.bodyBold }}>
                      {formatAmount(totalById.get(it.id) ?? 0)}
                    </Text>
                  </View>
                )}
              </View>
            ))}
          </>
        )}
        {/* TOTAUX */}
        <View
          wrap={false}
          style={[
            s.totalsWrap,
            {
              flexDirection: customization?.totalsPosition === "left" ? "row-reverse" : "row",
              justifyContent: customization?.totalsPosition === "center" ? "center" : "space-between",
            },
          ]}
        >
          <View
            style={[
              s.words,
              customization?.totalsPosition === "center"
                ? { flexGrow: 0, flexShrink: 1, flexBasis: "auto", maxWidth: "45%" }
                : { flex: 1 },
            ]}
          >
            <Text>
              {draft.type === "devis" ? "Arrêté le présent devis" : "Arrêtée la présente facture"} à la somme de :
            </Text>
            <Text style={{ fontFamily: effectiveTheme.fonts.bodyBold, color: p.text, marginTop: 2 }}>
              {capitalize(amountInWordsFCFA(totals.total))}.
            </Text>
          </View>
          <View style={s.totals}>
            {showSubtotal && (
              <View style={s.totalLine}>
                <Text style={{ color: p.textMuted }}>Sous-total</Text>
                <Text>{formatFCFA(totals.subtotal)}</Text>
              </View>
            )}
            {showDiscounts && totals.discount > 0 && (
              <View style={s.totalLine}>
                <Text style={{ color: p.textMuted }}>Remise</Text>
                <Text>-{formatFCFA(totals.discount)}</Text>
              </View>
            )}
            {showTotal && (
              <View style={s.grand}>
                <Text style={s.grandLabel}>{customization?.totalLabel?.trim() || (draft.type === "devis" ? "TOTAL DU DEVIS" : "TOTAL À PAYER")}</Text>
                <Text style={s.grandValue}>{formatFCFA(totals.total)}</Text>
              </View>
            )}
          </View>
        </View>
        {/* SECTIONS PERSONNALISÉES ET FIN DE DOCUMENT */}
        {(customization?.sectionOrder ?? ["paymentMobile", "payment", "notes", "paymentTerms", "signature", "custom"]).map((sectionId) => {
          if (sectionId === "paymentMobile") {
            if (!(company.floozNumber || company.tmoneyNumber)) return null;
            return (
              <View key={sectionId} style={[s.section, s.box]} wrap={false}>
                <Text style={s.boxLabel}>Paiement mobile</Text>
                <View style={s.row}>
                  {company.floozNumber ? (
                    <Text style={{ marginRight: 18 }}>
                      <Text style={{ fontFamily: effectiveTheme.fonts.bodyBold }}>Flooz : </Text>
                      {displayPhone(company.floozNumber)}
                    </Text>
                  ) : null}
                  {company.tmoneyNumber ? (
                    <Text>
                      <Text style={{ fontFamily: effectiveTheme.fonts.bodyBold }}>TMoney : </Text>
                      {displayPhone(company.tmoneyNumber)}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          }
          if (sectionId === "notes") {
            if (!draft.notes.trim() && !customization?.note?.trim()) return null;
            return (
              <View key={sectionId} style={[s.section, s.box]}>
                <Text style={s.boxLabel}>Notes</Text>
                {draft.notes.trim() ? <Text>{draft.notes.trim()}</Text> : null}
                {customization?.note?.trim() ? <Text style={{ marginTop: draft.notes.trim() ? 4 : 0 }}>{customization.note.trim()}</Text> : null}
              </View>
            );
          }
          if (sectionId === "paymentTerms" || sectionId === "payment") {
            const paymentTerms = customization?.paymentTerms?.trim();
            const showPaymentTerms = customization?.blocks.paymentTerms ?? Boolean(paymentTerms);
            if (!showPaymentTerms || !paymentTerms) return null;
            return (
              <View key={sectionId} style={[s.section, s.box]}>
                <Text style={s.boxLabel}>Conditions de paiement</Text>
                <Text>{paymentTerms}</Text>
              </View>
            );
          }
          if (sectionId === "signature") {
            const showSignature = customization?.blocks.signature ?? false;
            const showStamp = customization?.blocks.stamp ?? false;
            if (!showSignature && !showStamp) return null;
            return (
              <View key={sectionId} style={[s.section, { marginTop: 24 }]} wrap={false}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 32, marginTop: 24 }}>
                  {showSignature ? (
                    <View style={{ width: 210, borderTopWidth: 0.75, borderColor: p.textMuted, paddingTop: 5 }}>
                      <Text style={{ textAlign: "center", color: p.textMuted }}>Signature</Text>
                    </View>
                  ) : null}
                  {showStamp ? (
                    <View style={{ width: 140, height: 70, borderWidth: 1, borderColor: p.primaryText, borderRadius: 4, alignItems: "center", justifyContent: "center", marginLeft: showSignature ? 0 : "auto" }}>
                      <Text style={{ color: p.primaryText, fontFamily: effectiveTheme.fonts.headingBold, letterSpacing: 1 }}>CACHET</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          }
          if (sectionId === "custom") {
            const fields = (customization?.customFields ?? []).filter((f) => f.label || f.value);
            if (!fields.length) return null;
            return (
              <View key={sectionId} style={[s.section, s.box]}>
                <Text style={s.boxLabel}>Informations complémentaires</Text>
                {fields.map((field) => (
                  <Text key={field.id}>
                    <Text style={{ fontFamily: effectiveTheme.fonts.bodyBold }}>{field.label}{field.label ? " : " : ""}</Text>
                    {field.value}
                  </Text>
                ))}
              </View>
            );
          }
          return null;
        })}
        {/* PIED DE PAGE (répété sur chaque page) */}
        {(customization?.blocks.footer ?? true) && (
          <View style={s.footer} fixed>
            <Text style={{ flex: 1, paddingRight: 12 }}>
              {customization?.footerText?.trim() || companyName}
              {!customization?.footerText?.trim() && company.phone ? ` · ${displayPhone(company.phone)}` : ""}
            </Text>
            {dynamicPageFooter ? (
              <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`} />
            ) : (
              <Text>FACTURE PRO</Text>
            )}
          </View>
        )}
      </Page>
    </Document>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
