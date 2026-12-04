import type { DocumentType } from "./types";

/** Statuts d'un document (miroir de src/db/app-schema.ts, utilisable côté navigateur). */
export type DocumentStatus = "brouillon" | "envoye" | "accepte" | "refuse" | "paye" | "annule";

export const STATUSES_BY_TYPE: Record<DocumentType, readonly DocumentStatus[]> = {
  devis: ["brouillon", "envoye", "accepte", "refuse", "annule"],
  facture: ["brouillon", "envoye", "paye", "annule"],
};

export const STATUS_LABEL: Record<DocumentStatus, string> = {
  brouillon: "Brouillon",
  envoye: "Envoyé",
  accepte: "Accepté",
  refuse: "Refusé",
  paye: "Payé",
  annule: "Annulé",
};

export const STATUS_TONE: Record<DocumentStatus, "neutral" | "default" | "success" | "warning" | "destructive" | "outline"> = {
  brouillon: "outline",
  envoye: "default",
  accepte: "success",
  refuse: "destructive",
  paye: "success",
  annule: "neutral",
};
