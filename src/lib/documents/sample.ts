import { computeTotals } from "./calc";
import type { DocumentDraft, DocumentType } from "./types";
import { todayIso } from "../format";

/**
 * Document d'exemple pour les miniatures et l'aperçu du design.
 * Il est affiché comme tel (« Exemple ») et n'est jamais enregistré.
 */
export function sampleDraft(type: DocumentType): DocumentDraft {
  const items = [
    { id: "s1", description: "Main d'œuvre — installation complète", quantity: 1, unit: "h", unitPrice: 45000 },
    { id: "s2", description: "Fournitures et matériel", quantity: 3, unitPrice: 12500 },
    { id: "s3", description: "Déplacement", quantity: 1, unitPrice: 5000 },
  ];
  return {
    type,
    numero: type === "devis" ? "DEV-001" : "FAC-001",
    date: todayIso(),
    client: { name: "Client exemple", phone: "90123456", neighborhood: "Tokoin, Lomé" },
    items,
    discount: 2500,
    notes: "Exemple de document : vos vraies informations apparaîtront ici.",
  };
}

export function sampleTotals(draft: DocumentDraft) {
  return computeTotals(draft.items, draft.discount);
}
