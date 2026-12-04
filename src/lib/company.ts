import type { CompanyInfo } from "./documents/types";
import { normalizeTogoPhone } from "./phone";

export const EMPTY_COMPANY: CompanyInfo = {
  name: "",
  phone: "",
  neighborhood: "",
  city: "Lomé",
  floozNumber: "",
  tmoneyNumber: "",
  slogan: "",
  logoUrl: null,
};

export type CompanyInput = Omit<CompanyInfo, "logoUrl" | "logoThumbUrl">;
export type CompanyErrors = Partial<Record<keyof CompanyInput, string>>;

const PHONE_FIELDS = ["phone", "floozNumber", "tmoneyNumber"] as const;

/** Validation partagée navigateur / serveur. Retourne {} si tout est valide. */
export function validateCompany(c: CompanyInput): CompanyErrors {
  const e: CompanyErrors = {};
  if (!c.name.trim()) e.name = "Indiquez le nom de votre entreprise ou activité.";
  else if (c.name.length > 120) e.name = "120 caractères maximum.";
  if (!c.phone.trim()) e.phone = "Le numéro de téléphone est nécessaire sur vos documents.";
  for (const k of PHONE_FIELDS) {
    if (c[k].trim() && !e[k]) {
      const p = normalizeTogoPhone(c[k]);
      if (!p.ok) e[k] = p.error;
    }
  }
  if (c.neighborhood.length > 120) e.neighborhood = "120 caractères maximum.";
  if (c.city.length > 80) e.city = "80 caractères maximum.";
  if (c.slogan.length > 140) e.slogan = "140 caractères maximum.";
  return e;
}

/** Nettoie une saisie inconnue (ex. FormData) en CompanyInput, numéros normalisés. */
export function sanitizeCompany(raw: Record<string, unknown>): CompanyInput {
  const str = (k: string, max: number) => (typeof raw[k] === "string" ? (raw[k] as string).trim().slice(0, max + 1) : "");
  const c: CompanyInput = {
    name: str("name", 120),
    phone: str("phone", 30),
    neighborhood: str("neighborhood", 120),
    city: str("city", 80) || "Lomé",
    floozNumber: str("floozNumber", 30),
    tmoneyNumber: str("tmoneyNumber", 30),
    slogan: str("slogan", 140),
  };
  for (const k of PHONE_FIELDS) {
    const p = normalizeTogoPhone(c[k]);
    if (c[k] && p.ok) c[k] = p.national;
  }
  return c;
}
