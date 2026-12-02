/**
 * Préparation du message WhatsApp (lien wa.me). Le PDF n'est PAS joint
 * automatiquement : WhatsApp ne le permet pas depuis un lien. L'utilisateur
 * télécharge/partage le PDF puis le joint lui-même.
 */
import { formatFCFA } from "./format";
import { DOCUMENT_LABEL, type DocumentType } from "./documents/types";
import { normalizeTogoPhone } from "./phone";

export interface WhatsAppMessageInput {
  companyName: string;
  clientName: string;
  type: DocumentType;
  numero: string | null;
  total: number;
}

export function buildWhatsAppMessage(i: WhatsAppMessageInput): string {
  const label = DOCUMENT_LABEL[i.type].toLowerCase();
  const ref = i.numero ? ` n° ${i.numero}` : "";
  const greeting = i.clientName.trim() ? `Bonjour ${i.clientName.trim()},` : "Bonjour,";
  const company = i.companyName.trim() || "notre entreprise";
  const closing =
    i.type === "devis"
      ? "N'hésitez pas à nous contacter pour toute question ou pour valider ce devis."
      : "Merci pour votre confiance. N'hésitez pas à nous contacter pour toute question.";
  return [
    greeting,
    "",
    `Veuillez trouver ci-joint votre ${label}${ref} de la part de ${company}.`,
    `Montant total : ${formatFCFA(i.total).replace(/ /g, " ")}`,
    "",
    closing,
    "",
    `${company}`,
  ].join("\n");
}

export type WhatsAppLinkResult = { ok: true; url: string } | { ok: false; error: string };

/** Sans numéro, WhatsApp s'ouvre et l'utilisateur choisit lui-même le contact. */
export function buildWhatsAppLink(phone: string, message: string): WhatsAppLinkResult {
  const text = encodeURIComponent(message);
  if (!phone.trim()) return { ok: true, url: `https://wa.me/?text=${text}` };
  const p = normalizeTogoPhone(phone);
  if (!p.ok) return { ok: false, error: p.error };
  return { ok: true, url: `https://wa.me/${p.international}?text=${text}` };
}
