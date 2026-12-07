import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { CompanyInfo } from "@/lib/documents/types";
import { DOCUMENT_LABEL, type DocumentType } from "@/lib/documents/types";
import { formatAmount, formatDateLong, formatFCFA } from "@/lib/format";
import { PAYMENT_METHOD_LABEL } from "@/lib/data/payments-labels";
import type { PaymentMethod } from "@/db/schema";

export interface PaymentReceiptProps {
  company: CompanyInfo;
  receiptNumber: string;
  paidAt: string;
  amount: number;
  method: PaymentMethod;
  reference: string;
  clientName: string;
  documentType: DocumentType;
  documentNumero: string;
  documentTotal: number;
  paidBefore: number;
  remainingAfter: number;
}

const COLOR = {
  primary: "#0b6e4f",
  ink: "#1c2321",
  muted: "#5b6663",
  border: "#d9e0dd",
  soft: "#f1f5f3",
};

const s = StyleSheet.create({
  page: { padding: 42, fontSize: 10, color: COLOR.ink, fontFamily: "Helvetica", lineHeight: 1.45 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 22 },
  logo: { width: 54, height: 54, objectFit: "contain", marginBottom: 6 },
  companyName: { fontSize: 15, fontFamily: "Helvetica-Bold" },
  muted: { color: COLOR.muted, fontSize: 9 },
  receiptBox: { borderWidth: 1, borderColor: COLOR.primary, borderRadius: 4, paddingVertical: 8, paddingHorizontal: 12, alignItems: "flex-end" },
  receiptLabel: { fontSize: 14, fontFamily: "Helvetica-Bold", color: COLOR.primary, letterSpacing: 1 },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  band: { backgroundColor: COLOR.soft, borderRadius: 6, padding: 14, marginTop: 16, marginBottom: 16 },
  row: { flexDirection: "row", marginBottom: 4 },
  label: { width: 130, color: COLOR.muted },
  value: { flex: 1, fontFamily: "Helvetica-Bold" },
  table: { borderTopWidth: 0.6, borderColor: COLOR.border, marginTop: 8 },
  tr: { flexDirection: "row", borderBottomWidth: 0.6, borderColor: COLOR.border, paddingVertical: 7 },
  th: { flex: 1, color: COLOR.muted, fontSize: 9 },
  td: { flex: 1 },
  totalBox: { marginTop: 14, alignSelf: "flex-end", minWidth: 250, borderTopWidth: 1, borderColor: COLOR.primary, paddingTop: 8 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 3 },
  totalLabel: { color: COLOR.muted },
  totalValue: { fontFamily: "Helvetica-Bold" },
  grand: { fontSize: 15, fontFamily: "Helvetica-Bold", color: COLOR.primary },
  footer: { position: "absolute", bottom: 34, left: 42, right: 42, borderTopWidth: 0.6, borderColor: COLOR.border, paddingTop: 8, color: COLOR.muted, fontSize: 8, textAlign: "center" },
});

/** Reçu de règlement (A4, imprimable), généré côté serveur, sans données d'autres entreprises. */
export function PaymentReceiptPdf(p: PaymentReceiptProps) {
  const contact = [p.company.phone, p.company.neighborhood, p.company.city].filter(Boolean).join(" · ");
  return (
    <Document title={`Reçu ${p.receiptNumber}`} author={p.company.name || "FACTURE PRO"} language="fr">
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <View style={{ maxWidth: 300 }}>
            {p.company.logoUrl ? <Image src={p.company.logoUrl} style={s.logo} /> : null}
            <Text style={s.companyName}>{p.company.name || "Mon entreprise"}</Text>
            {p.company.slogan ? <Text style={s.muted}>{p.company.slogan}</Text> : null}
            {contact ? <Text style={s.muted}>{contact}</Text> : null}
            {p.company.floozNumber || p.company.tmoneyNumber ? (
              <Text style={s.muted}>
                {[p.company.floozNumber && `Flooz ${p.company.floozNumber}`, p.company.tmoneyNumber && `TMoney ${p.company.tmoneyNumber}`]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            ) : null}
          </View>
          <View style={s.receiptBox}>
            <Text style={s.receiptLabel}>REÇU</Text>
            <Text style={s.muted}>{p.receiptNumber}</Text>
          </View>
        </View>

        <Text style={s.title}>Reçu de paiement</Text>
        <Text style={s.muted}>Émis le {formatDateLong(p.paidAt)}</Text>

        <View style={s.band}>
          <View style={s.row}>
            <Text style={s.label}>Reçu de</Text>
            <Text style={s.value}>{p.clientName || "—"}</Text>
          </View>
          <View style={s.row}>
            <Text style={s.label}>Document réglé</Text>
            <Text style={s.value}>
              {DOCUMENT_LABEL[p.documentType]} {p.documentNumero}
            </Text>
          </View>
          <View style={s.row}>
            <Text style={s.label}>Moyen de paiement</Text>
            <Text style={s.value}>{PAYMENT_METHOD_LABEL[p.method]}</Text>
          </View>
          {p.reference ? (
            <View style={s.row}>
              <Text style={s.label}>Référence</Text>
              <Text style={s.value}>{p.reference}</Text>
            </View>
          ) : null}
        </View>

        <View style={s.table}>
          <View style={s.tr}>
            <Text style={[s.th, { flex: 3 }]}>Désignation</Text>
            <Text style={[s.th, { textAlign: "right" }]}>Montant</Text>
          </View>
          <View style={s.tr}>
            <Text style={[s.td, { flex: 3 }]}>Règlement reçu ({PAYMENT_METHOD_LABEL[p.method]})</Text>
            <Text style={[s.td, { textAlign: "right", fontFamily: "Helvetica-Bold" }]}>{formatAmount(p.amount)} FCFA</Text>
          </View>
        </View>

        <View style={s.totalBox}>
          <View style={s.totalRow}>
            <Text style={s.totalLabel}>Montant du {p.documentType === "facture" ? "règlement" : "versement"}</Text>
            <Text style={s.grand}>{formatFCFA(p.amount)}</Text>
          </View>
          <View style={s.totalRow}>
            <Text style={s.totalLabel}>Total du document</Text>
            <Text style={s.totalValue}>{formatFCFA(p.documentTotal)}</Text>
          </View>
          <View style={s.totalRow}>
            <Text style={s.totalLabel}>Déjà réglé avant ce paiement</Text>
            <Text style={s.totalValue}>{formatFCFA(p.paidBefore)}</Text>
          </View>
          <View style={s.totalRow}>
            <Text style={s.totalLabel}>Reste à payer</Text>
            <Text style={s.totalValue}>{formatFCFA(p.remainingAfter)}</Text>
          </View>
        </View>

        <Text style={[s.muted, { marginTop: 18 }]}>
          Ce reçu atteste uniquement du montant encaissé indiqué. Il ne remplace pas la facture.
        </Text>

        <Text style={s.footer}>
          {p.company.name || "FACTURE PRO"} · Reçu {p.receiptNumber} · Document {p.documentNumero} · Généré par FACTURE PRO
        </Text>
      </Page>
    </Document>
  );
}
