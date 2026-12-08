export type DocumentType = "devis" | "facture";

export const DOCUMENT_LABEL: Record<DocumentType, string> = { devis: "Devis", facture: "Facture" };
export const DOCUMENT_PREFIX: Record<DocumentType, string> = { devis: "DEV", facture: "FAC" };

export interface LineItem {
  id: string;
  /** Référence facultative. */
  reference?: string;
  description: string;
  /** Description facultative. */
  details?: string;
  quantity: number;
  /** Unité de mesure (u, kg, m, m2, h, forfait, personnalisée…). */
  unit?: string;
  /** Prix unitaire en FCFA (entier). */
  unitPrice: number;
  /** Remise facultative sur la ligne en FCFA (entier). */
  lineDiscount?: number;
}

export interface DocumentClient {
  name: string;
  phone: string;
  neighborhood: string;
}

export interface DocumentDraft {
  type: DocumentType;
  /** Numéro attribué par le serveur à l'enregistrement. null = pas encore enregistré. */
  numero: string | null;
  date: string; // YYYY-MM-DD
  dueDate?: string | null; // YYYY-MM-DD (factures)
  client: DocumentClient;
  items: LineItem[];
  /** Remise en FCFA (entier). */
  discount: number;
  notes: string;
}

export interface CompanyInfo {
  name: string;
  phone: string;
  neighborhood: string;
  city: string;
  floozNumber: string;
  tmoneyNumber: string;
  slogan: string;
  /** Logo pour le PDF : URL Cloudinary (variante PNG optimisée, voir lib/cloudinary/rules). */
  logoUrl: string | null;
  /** Logo pour l'écran : variante f_auto/q_auto plus légère. */
  logoThumbUrl?: string | null;
}

export interface Totals {
  lines: { id: string; total: number }[];
  subtotal: number;
  discount: number;
  total: number;
}
