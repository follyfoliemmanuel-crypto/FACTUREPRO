export type LogoPosition = "left" | "center" | "right";
export type FontFamilyId = "Helvetica" | "Times-Roman" | "Courier";
export type DocumentSectionId = "payment" | "notes" | "paymentTerms" | "signature" | "custom" | "paymentMobile";

export interface DocumentCustomization {
  version: 1;
  showLogo: boolean;
  logoSize: number; // max width in pt
  logoPosition: LogoPosition;
  companyPosition: "left" | "right";
  showCompany: boolean;
  showClient: boolean;
  showDocumentInfo: boolean;
  clientPosition: "left" | "right" | "full";
  documentInfoPosition: "left" | "right";
  totalsPosition: "left" | "center" | "right";
  itemsTable: "simple" | "striped" | "bordered";
  fontFamily: FontFamilyId;
  bodyFontSize: number;
  titleSize: number;
  textScale: number;
  margins: number;
  spacing: number;
  documentTitle: string;
  clientLabel: string;
  itemsLabel: string;
  totalLabel: string;
  footerText: string;
  paymentTerms: string;
  note: string;
  customFields: { id: string; label: string; value: string }[];
  blocks: {
    companyHeader: boolean;
    logo: boolean; // alias kept; showLogo controls image rendering
    client: boolean; // alias kept; showClient controls rendering
    documentInfo: boolean; // alias kept; showDocumentInfo controls rendering
    items: boolean;
    subtotal: boolean;
    discounts: boolean;
    total: boolean;
    paymentTerms: boolean;
    signature: boolean;
    stamp: boolean;
    footer: boolean;
    reference: boolean;
    description: boolean;
    details: boolean;
    quantity: boolean;
    unit: boolean;
    unitPrice: boolean;
    discount: boolean;
    totalColumn: boolean;
  };
  sectionOrder: DocumentSectionId[];
}

export const DEFAULT_DOCUMENT_CUSTOMIZATION: DocumentCustomization = {
  version: 1,
  showLogo: true,
  logoSize: 90,
  logoPosition: "left",
  companyPosition: "left",
  showCompany: true,
  showClient: true,
  showDocumentInfo: true,
  clientPosition: "full",
  documentInfoPosition: "right",
  totalsPosition: "right",
  itemsTable: "simple",
  fontFamily: "Helvetica",
  bodyFontSize: 9.5,
  titleSize: 20,
  textScale: 1,
  margins: 36,
  spacing: 16,
  documentTitle: "",
  clientLabel: "",
  itemsLabel: "",
  totalLabel: "",
  footerText: "",
  paymentTerms: "",
  note: "",
  customFields: [],
  blocks: {
    companyHeader: true,
    logo: true,
    client: true,
    documentInfo: true,
    reference: false,
    description: true,
    details: false,
    quantity: true,
    unit: true,
    unitPrice: true,
    discount: false,
    totalColumn: true,
    items: true,
    subtotal: true,
    discounts: true,
    total: true,
    paymentTerms: false,
    signature: false,
    stamp: false,
    footer: true,
  },
  sectionOrder: ["paymentMobile", "payment", "notes", "paymentTerms", "signature", "custom"],
};

export function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

export function str(v: unknown, max = 200): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export function parseDocumentCustomization(raw: unknown): DocumentCustomization {
  const d = DEFAULT_DOCUMENT_CUSTOMIZATION;
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<DocumentCustomization>;
  const blocks = (r.blocks && typeof r.blocks === "object" ? r.blocks : {}) as Partial<DocumentCustomization["blocks"]>;
  const customFields = Array.isArray(r.customFields) ? r.customFields.slice(0, 12) : [];
  const orderRaw = Array.isArray(r.sectionOrder) ? r.sectionOrder : d.sectionOrder;
  const allowed: DocumentSectionId[] = ["paymentMobile", "payment", "notes", "paymentTerms", "signature", "custom"];
  const sectionOrder = allowed.filter((id) => orderRaw.includes(id));
  return {
    ...d,
    ...r,
    version: 1,
    showLogo: r.showLogo !== false,
    logoSize: clamp(r.logoSize, 32, 140, d.logoSize),
    logoPosition: r.logoPosition === "center" || r.logoPosition === "right" ? r.logoPosition : "left",
    companyPosition: r.companyPosition === "right" ? "right" : "left",
    showCompany: r.showCompany !== false,
    showClient: r.showClient !== false,
    showDocumentInfo: r.showDocumentInfo !== false,
    clientPosition: r.clientPosition === "left" || r.clientPosition === "right" ? r.clientPosition : "full",
    documentInfoPosition: r.documentInfoPosition === "left" ? "left" : "right",
    totalsPosition: r.totalsPosition === "left" || r.totalsPosition === "center" ? r.totalsPosition : "right",
    itemsTable: r.itemsTable === "striped" || r.itemsTable === "bordered" ? r.itemsTable : "simple",
    fontFamily: r.fontFamily === "Times-Roman" || r.fontFamily === "Courier" ? r.fontFamily : "Helvetica",
    bodyFontSize: clamp(r.bodyFontSize, 7, 14, d.bodyFontSize),
    titleSize: clamp(r.titleSize, 12, 32, d.titleSize),
    textScale: clamp(r.textScale, 0.8, 1.25, d.textScale),
    margins: clamp(r.margins, 24, 60, d.margins),
    spacing: clamp(r.spacing, 6, 32, d.spacing),
    documentTitle: str(r.documentTitle, 80),
    clientLabel: str(r.clientLabel, 80),
    itemsLabel: str(r.itemsLabel, 80),
    totalLabel: str(r.totalLabel, 80),
    footerText: str(r.footerText, 300),
    paymentTerms: str(r.paymentTerms, 800),
    note: str(r.note, 800),
    customFields: customFields
      .map((f, i) => ({
        id: str((f as { id?: unknown })?.id, 40) || `field-${i + 1}`,
        label: str((f as { label?: unknown })?.label, 80),
        value: str((f as { value?: unknown })?.value, 300),
      }))
      .filter((f) => f.label || f.value),
    blocks: { ...d.blocks, ...blocks },
    sectionOrder: sectionOrder.length ? sectionOrder : d.sectionOrder,
  };
}

export function docSettingsOf(raw: unknown): DocumentCustomization {
  return parseDocumentCustomization(raw);
}
