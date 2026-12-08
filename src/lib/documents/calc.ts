/**
 * Calculs des montants. Fonctions pures, partagées par l'interface (calcul
 * instantané) et par le serveur (src/lib/data/documents.ts) qui recalcule tout avant
 * sauvegarde sans jamais réutiliser les totaux envoyés par le navigateur.
 *
 * Le FCFA n'a pas de subdivision : tous les montants sont des entiers.
 */
import { DOCUMENT_PREFIX, type DocumentDraft, type DocumentType, type LineItem, type Totals } from "./types";

export const MAX_AMOUNT = 999_999_999_999; // garde-fou (< Number.MAX_SAFE_INTEGER)
export const MAX_QUANTITY = 1_000_000;
export const MAX_LINES = 200;

export function lineTotal(item: Pick<LineItem, "quantity" | "unitPrice"> & Partial<Pick<LineItem, "lineDiscount">>): number {
  const q = Number.isFinite(item.quantity) ? item.quantity : 0;
  const p = Number.isFinite(item.unitPrice) ? item.unitPrice : 0;
  // Quantité à 2 décimales max : calcul en centièmes pour éviter les erreurs flottantes.
  const gross = Math.round((Math.round(q * 100) * Math.round(p)) / 100);
  const rawDiscount = Number.isFinite(item.lineDiscount) ? Number(item.lineDiscount) : 0;
  const discount = Math.max(0, Math.min(gross, Math.round(rawDiscount)));
  return Math.max(0, gross - discount);
}

export function computeTotals(items: LineItem[], discount: number): Totals {
  const lines = items.map((it) => ({ id: it.id, total: lineTotal(it) }));
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const d = Math.max(0, Math.min(Math.round(Number.isFinite(discount) ? discount : 0), subtotal));
  return { lines, subtotal, discount: d, total: subtotal - d };
}

export type DraftErrors = Partial<Record<string, string>>;

/** Validation métier commune client/serveur. Retourne {} si le document est valide. */
export function validateDraft(draft: DocumentDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (draft.type !== "devis" && draft.type !== "facture") errors.type = "Type de document invalide.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || Number.isNaN(Date.parse(draft.date))) errors.date = "Date invalide.";
  if (!draft.client.name.trim()) errors["client.name"] = "Indiquez le nom du client.";
  if (draft.client.name.length > 120) errors["client.name"] = "Nom trop long (120 caractères max).";

  const filled = draft.items.filter((it) => it.description.trim() || it.unitPrice || it.quantity);
  if (filled.length === 0) errors.items = "Ajoutez au moins une prestation ou un article.";
  if (draft.items.length > MAX_LINES) errors.items = `${MAX_LINES} lignes maximum.`;

  draft.items.forEach((it, i) => {
    const key = `items.${i}`;
    const empty = !it.description.trim() && !it.unitPrice && !it.quantity;
    if (empty) return;
    if (!it.description.trim()) errors[`${key}.description`] = "Désignation manquante.";
    else if (it.description.length > 300) errors[`${key}.description`] = "300 caractères maximum.";
    if (!Number.isFinite(it.quantity) || it.quantity <= 0) errors[`${key}.quantity`] = "Quantité invalide.";
    else if (it.quantity > MAX_QUANTITY) errors[`${key}.quantity`] = "Quantité trop élevée.";
    if (!Number.isInteger(it.unitPrice) || it.unitPrice < 0) errors[`${key}.unitPrice`] = "Prix invalide.";
    else if (it.unitPrice > MAX_AMOUNT) errors[`${key}.unitPrice`] = "Prix trop élevé.";
    if (it.reference && it.reference.length > 80) errors[`${key}.reference`] = "Référence trop longue (80 caractères max).";
    if (it.details && it.details.length > 1000) errors[`${key}.details`] = "Description trop longue (1000 caractères max).";
    if (it.unit && it.unit.trim().length > 40) errors[`${key}.unit`] = "Unité trop longue (40 caractères max).";
    if (it.lineDiscount !== undefined && it.lineDiscount !== null) {
      const gross = Number.isFinite(it.quantity) && Number.isFinite(it.unitPrice) ? Math.round(it.quantity * it.unitPrice) : 0;
      if (!Number.isInteger(it.lineDiscount) || it.lineDiscount < 0) errors[`${key}.lineDiscount`] = "Remise de ligne invalide.";
      else if (it.lineDiscount > gross) errors[`${key}.lineDiscount`] = "La remise dépasse le montant de la ligne.";
    }
  });

  const totals = computeTotals(draft.items, draft.discount);
  if (!Number.isInteger(draft.discount) || draft.discount < 0) errors.discount = "Remise invalide.";
  else if (draft.discount > totals.subtotal) errors.discount = "La remise dépasse le sous-total.";
  if (totals.total > MAX_AMOUNT) errors.total = "Montant total trop élevé.";
  if (draft.notes.length > 1000) errors.notes = "Notes : 1000 caractères maximum.";
  return errors;
}

/** Lignes réellement remplies (les lignes vides ne vont ni dans le PDF ni en base). */
export function meaningfulItems(items: LineItem[]): LineItem[] {
  return items.filter((it) => it.description.trim() || it.unitPrice || it.quantity);
}

/** Format d'un numéro (attribué côté serveur, voir src/lib/data/documents.ts). */
export function formatNumero(type: DocumentType, sequence: number): string {
  return `${DOCUMENT_PREFIX[type]}-${String(sequence).padStart(3, "0")}`;
}
