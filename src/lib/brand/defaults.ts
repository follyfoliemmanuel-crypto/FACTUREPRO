import type { BrandSettings, RoleColors } from "./types";

/**
 * Valeurs de secours lorsque l'analyse du logo échoue ou qu'aucun logo n'est fourni.
 * Ce sont les SEULES couleurs de document codées en dur dans l'application.
 */
export const FALLBACK_ROLES: RoleColors = {
  primary: "#0b6e4f",
  secondary: "#1f3a4d",
  accent: "#e0a030",
};

export function defaultBrandSettings(): BrandSettings {
  return {
    version: 1,
    analysis: null,
    variant: 0,
    autoRoles: { ...FALLBACK_ROLES },
    mode: "auto",
    manual: {},
    sameStyleForBoth: true,
    quoteStyle: "classique",
    invoiceStyle: "classique",
  };
}
