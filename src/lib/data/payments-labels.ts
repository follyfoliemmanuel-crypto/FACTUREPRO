import type { PaymentMethod } from "@/db/schema";

/** Libellés partagés client/serveur (aucune donnée sensible). */
export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  espece: "Espèces",
  flooz: "Flooz",
  tmoney: "TMoney",
  virement: "Virement",
  cheque: "Chèque",
  autre: "Autre",
};
