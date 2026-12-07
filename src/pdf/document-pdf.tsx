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
import { DOCUMENT_LABEL } from "@/lib/documents/types";
import { formatAmount, formatDateLong, formatFCFA, formatQuantity } from "@/lib/format";
import { amountInWordsFCFA } from "@/lib/amount-in-words";
import { normalizeTogoPhone } from "@/lib/phone";

export interface DocumentPdfProps {
  draft: DocumentDraft;
  company: CompanyInfo;
  theme: DocumentTheme;
  totals: Totals;
}

const displayPhone = (raw: string) => {
  const p = normalizeTogoPhone(raw);
  return p.ok ? p.display : raw;
};

function makeStyles(t: DocumentTheme) {
  const p = t.palette;
  const pad = t.pagePadding;
  return StyleSheet.create({
    page: {
      backgroundColor: p.background,
      color: p.text,
      fontFamily: t.fonts.body,
      fontSize: 9.5,
      lineHeight: 1.4,
      paddingTop: pad,
      paddingHorizontal: pad,
      paddingBottom: pad + 28,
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
    companyBlock: { flexDirection: "row", alignItems: "center", maxWidth: "62%" },
    logo: { maxWidth: 90, maxHeight: 64, objectFit: "contain" },
    companyName: { fontFamily: t.fonts.headingBold, fontSize: 14, lineHeight: 1.2 },
    slogan: { fontSize: 8.5, marginTop: 2 },
    contact: { fontSize: 8.5, marginTop: 1 },
    titleBlock: { alignItems: "flex-end" },
    title: {
      fontFamily: t.fonts.heading,
      fontSize: t.title.size,
      letterSpacing: t.title.letterSpacing,
      color: t.title.color,
    },
    metaLine: { fontSize: 9, marginTop: 2 },
    draftTag: { fontSize: 8, marginTop: 4, paddingVertical: 2, paddingHorizontal: 6, borderWidth: 0.75, borderRadius: 3 },
    minimalHeader: { alignItems: "center", marginBottom: 8 },
    splitBox: {
      backgroundColor: p.primaryFill,
      borderRadius: 8,
      paddingVertical: 10,
      paddingHorizontal: 14,
      alignItems: "flex-end",
    },
    stampBox: {
      borderWidth: 1.5,
      borderColor: p.primaryText,
      borderRadius: 2,
      paddingVertical: 8,
      paddingHorizontal: 12,
      alignItems: "flex-end",
    },
    hairline: { height: 0.5, backgroundColor: t.table.headerBorder, marginVertical: 14 },
    // --- Encadrés
    boxes: { flexDirection: "row", marginTop: t.sectionGap, marginBottom: t.sectionGap },
    box: {
      flex: 1,
      padding: 10,
      borderRadius: t.box.radius,
      borderWidth: t.box.borderWidth,
      borderColor: t.box.border,
      backgroundColor: t.box.bg ?? p.background,
    },
    boxLabel: { fontFamily: t.fonts.bodyBold, fontSize: 7.5, letterSpacing: 0.8, color: t.box.labelColor, marginBottom: 4 },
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
    th: { fontFamily: t.fonts.bodyBold, fontSize: 8, color: t.table.headerText, paddingVertical: 7, paddingHorizontal: 6, letterSpacing: 0.5 },
    tr: { flexDirection: "row", borderBottomWidth: t.table.borderWidth || 0.5, borderColor: t.table.rowBorder },
    td: { paddingVertical: 6, paddingHorizontal: 6 },
    cDesc: { flex: 1 },
    cQty: { width: 52, textAlign: "right" },
    cPrice: { width: 82, textAlign: "right" },
    cTotal: { width: 90, textAlign: "right" },
    // --- Totaux
    totalsWrap: { flexDirection: "row", justifyContent: "space-between", marginTop: 14 },
    words: { flex: 1, paddingRight: 18, fontSize: 8.5, color: p.textMuted },
    totals: { width: 230 },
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
    grandLabel: { fontFamily: t.fonts.bodyBold, fontSize: 10, color: t.total.label, letterSpacing: 0.6 },
    grandValue: { fontFamily: t.fonts.headingBold, fontSize: t.total.variant === "block" ? 15 : 13, color: t.total.text },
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

export function DocumentPdf({ draft, company, theme, totals }: DocumentPdfProps) {
  const s = makeStyles(theme);
  const p = theme.palette;
  const label = DOCUMENT_LABEL[draft.type];
  const titleText = theme.title.uppercase ? label.toUpperCase() : label;
  const companyName = company.name.trim() || "Votre entreprise";
  const totalById = new Map(totals.lines.map((l) => [l.id, l.total]));
  const contactParts = [company.phone && displayPhone(company.phone), [company.neighborhood, company.city].filter(Boolean).join(", ")].filter(Boolean);

  const Meta = ({ color, align = "right" }: { color: string; align?: "right" | "center" }) => (
    <View style={{ alignItems: align === "right" ? "flex-end" : "center" }}>
      {draft.numero ? (
        <Text style={[s.metaLine, { color, fontFamily: theme.fonts.bodyBold }]}>N° {draft.numero}</Text>
      ) : (
        <Text style={[s.draftTag, { color, borderColor: color }]}>BROUILLON · numéro attribué à l&apos;enregistrement</Text>
      )}
      <Text style={[s.metaLine, { color }]}>Date : {formatDateLong(draft.date)}</Text>
      {draft.dueDate ? <Text style={[s.metaLine, { color }]}>Échéance : {formatDateLong(draft.dueDate)}</Text> : null}
    </View>
  );

  const Logo = () => (company.logoUrl ? <Image src={company.logoUrl} style={s.logo} /> : null);

  return (
    <Document title={`${label} ${draft.numero ?? "brouillon"} — ${companyName}`} author={companyName} creator="FACTURE PRO" producer="FACTURE PRO" language="fr">
      <Page size="A4" style={s.page}>
        {/* EN-TÊTE */}
        {theme.header === "band" && (
          <>
            <View style={s.band}>
              <View style={s.companyBlock}>
                {company.logoUrl && (
                  <View style={s.bandLogoBox}>
                    <Image src={company.logoUrl} style={{ maxWidth: 70, maxHeight: 48, objectFit: "contain" }} />
                  </View>
                )}
                <View>
                  <Text style={[s.companyName, { color: p.onPrimary }]}>{companyName}</Text>
                  {company.slogan ? <Text style={[s.slogan, { color: p.onPrimary }]}>{company.slogan}</Text> : null}
                  {contactParts.length > 0 && <Text style={[s.contact, { color: p.onPrimary }]}>{contactParts.join("  ·  ")}</Text>}
                </View>
              </View>
              <View style={s.titleBlock}>
                <Text style={s.title}>{titleText}</Text>
                <Meta color={p.onPrimary} />
              </View>
            </View>
            {theme.accentBar && <View style={s.accentBar} />}
          </>
        )}

        {theme.header === "structured" && (
          <>
            <View style={s.headerRow}>
              <View style={s.companyBlock}>
                {company.logoUrl && (
                  <View style={{ marginRight: 12 }}>
                    <Logo />
                  </View>
                )}
                <View>
                  <Text style={[s.companyName, { color: p.text }]}>{companyName}</Text>
                  {company.slogan ? <Text style={[s.slogan, { color: p.textMuted }]}>{company.slogan}</Text> : null}
                  {contactParts.map((c) => (
                    <Text key={c} style={[s.contact, { color: p.textMuted }]}>
                      {c}
                    </Text>
                  ))}
                </View>
              </View>
              <View style={s.titleBlock}>
                <Text style={s.title}>{titleText}</Text>
                <Meta color={p.text} />
              </View>
            </View>
            {theme.accentBar && <View style={s.accentBar} />}
          </>
        )}

        {theme.header === "split" && (
          <>
            <View style={s.headerRow}>
              <View style={s.companyBlock}>
                {company.logoUrl && (
                  <View style={{ marginRight: 12 }}>
                    <Logo />
                  </View>
                )}
                <View>
                  <Text style={[s.companyName, { color: p.text }]}>{companyName}</Text>
                  {company.slogan ? <Text style={[s.slogan, { color: p.textMuted }]}>{company.slogan}</Text> : null}
                  {contactParts.map((c) => (
                    <Text key={c} style={[s.contact, { color: p.textMuted }]}>
                      {c}
                    </Text>
                  ))}
                </View>
              </View>
              <View style={s.splitBox}>
                <Text style={[s.title, { color: p.onPrimary }]}>{titleText}</Text>
                <Meta color={p.onPrimary} />
              </View>
            </View>
            {theme.accentBar && <View style={s.accentBar} />}
          </>
        )}

        {theme.header === "stamp" && (
          <>
            <View style={s.headerRow}>
              <View style={s.companyBlock}>
                {company.logoUrl && (
                  <View style={{ marginRight: 12 }}>
                    <Logo />
                  </View>
                )}
                <View>
                  <Text style={[s.companyName, { color: p.text }]}>{companyName}</Text>
                  {company.slogan ? <Text style={[s.slogan, { color: p.textMuted }]}>{company.slogan}</Text> : null}
                  {contactParts.map((c) => (
                    <Text key={c} style={[s.contact, { color: p.textMuted }]}>
                      {c}
                    </Text>
                  ))}
                </View>
              </View>
              <View style={s.stampBox}>
                <Text style={s.title}>{titleText}</Text>
                <Meta color={p.textMuted} />
              </View>
            </View>
            {theme.accentBar && <View style={s.accentBar} />}
          </>
        )}

        {theme.header === "minimal" && (
          <View style={s.minimalHeader}>
            {company.logoUrl && (
              <View style={{ marginBottom: 10 }}>
                <Logo />
              </View>
            )}
            <Text style={{ fontFamily: theme.fonts.heading, fontSize: 16, letterSpacing: 1.5, color: p.text }}>{companyName}</Text>
            {company.slogan ? <Text style={[s.slogan, { color: p.textMuted, fontFamily: "Helvetica-Oblique" }]}>{company.slogan}</Text> : null}
            {contactParts.length > 0 && <Text style={[s.contact, { color: p.textMuted }]}>{contactParts.join("   ·   ")}</Text>}
            <View style={[s.hairline, { alignSelf: "stretch" }]} />
            <Text style={s.title}>{titleText}</Text>
            <View style={{ marginTop: 4 }}>
              <Meta color={p.textMuted} align="center" />
            </View>
          </View>
        )}

        {/* CLIENT */}
        <View style={s.boxes}>
          <View style={s.box}>
            <Text style={s.boxLabel}>{draft.type === "devis" ? "DEVIS ÉTABLI POUR" : "FACTURÉ À"}</Text>
            <Text style={s.boxStrong}>{draft.client.name.trim() || "—"}</Text>
            {draft.client.phone ? <Text style={{ color: p.textMuted }}>{displayPhone(draft.client.phone)}</Text> : null}
            {draft.client.neighborhood ? <Text style={{ color: p.textMuted }}>{draft.client.neighborhood}</Text> : null}
          </View>
        </View>

        {/* TABLEAU */}
        <View style={s.thead}>
          <Text style={[s.th, s.cDesc]}>DÉSIGNATION</Text>
          <Text style={[s.th, s.cQty]}>QTÉ</Text>
          <Text style={[s.th, s.cPrice]}>PRIX UNIT.</Text>
          <Text style={[s.th, s.cTotal]}>TOTAL</Text>
        </View>
        {draft.items.map((it, i) => (
          <View
            key={it.id}
            wrap={false}
            style={[s.tr, theme.table.rowAltBg && i % 2 === 1 ? { backgroundColor: theme.table.rowAltBg } : {}]}
          >
            <Text style={[s.td, s.cDesc]}>{it.description}</Text>
            <Text style={[s.td, s.cQty]}>{formatQuantity(it.quantity)}</Text>
            <Text style={[s.td, s.cPrice]}>{formatAmount(it.unitPrice)}</Text>
            <Text style={[s.td, s.cTotal, { fontFamily: theme.fonts.bodyBold }]}>{formatAmount(totalById.get(it.id) ?? 0)}</Text>
          </View>
        ))}

        {/* TOTAUX */}
        <View style={s.totalsWrap} wrap={false}>
          <View style={s.words}>
            <Text>
              {draft.type === "devis" ? "Arrêté le présent devis" : "Arrêtée la présente facture"} à la somme de :
            </Text>
            <Text style={{ fontFamily: theme.fonts.bodyBold, color: p.text, marginTop: 2 }}>
              {capitalize(amountInWordsFCFA(totals.total))}.
            </Text>
          </View>
          <View style={s.totals}>
            <View style={s.totalLine}>
              <Text style={{ color: p.textMuted }}>Sous-total</Text>
              <Text>{formatFCFA(totals.subtotal)}</Text>
            </View>
            {totals.discount > 0 && (
              <View style={s.totalLine}>
                <Text style={{ color: p.textMuted }}>Remise</Text>
                <Text>-{formatFCFA(totals.discount)}</Text>
              </View>
            )}
            <View style={s.grand}>
              <Text style={s.grandLabel}>{draft.type === "devis" ? "TOTAL DU DEVIS" : "TOTAL À PAYER"}</Text>
              <Text style={s.grandValue}>{formatFCFA(totals.total)}</Text>
            </View>
          </View>
        </View>

        {/* PAIEMENT MOBILE */}
        {(company.floozNumber || company.tmoneyNumber) && (
          <View style={[s.section, s.box, { flex: 0 }]} wrap={false}>
            <Text style={s.boxLabel}>PAIEMENT MOBILE</Text>
            <View style={s.row}>
              {company.floozNumber ? (
                <Text style={{ marginRight: 18 }}>
                  <Text style={{ fontFamily: theme.fonts.bodyBold }}>Flooz : </Text>
                  {displayPhone(company.floozNumber)}
                </Text>
              ) : null}
              {company.tmoneyNumber ? (
                <Text>
                  <Text style={{ fontFamily: theme.fonts.bodyBold }}>TMoney : </Text>
                  {displayPhone(company.tmoneyNumber)}
                </Text>
              ) : null}
            </View>
          </View>
        )}

        {/* NOTES */}
        {draft.notes.trim() ? (
          <View style={[s.section, s.box, { flex: 0 }]}>
            <Text style={s.boxLabel}>NOTES</Text>
            <Text>{draft.notes.trim()}</Text>
          </View>
        ) : null}

        {/* PIED DE PAGE (répété sur chaque page) */}
        <View style={s.footer} fixed>
          <Text>
            {companyName}
            {company.phone ? ` · ${displayPhone(company.phone)}` : ""}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
