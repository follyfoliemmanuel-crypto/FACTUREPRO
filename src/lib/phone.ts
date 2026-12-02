/**
 * Numéros togolais (indicatif +228).
 * Plan national ARCEP : numéro national significatif de 8 chiffres (XX XX XX XX).
 * Formats acceptés : "90 12 34 56", "90123456", "+228 90 12 34 56", "00228 90123456", "22890123456".
 */
export const TOGO_COUNTRY_CODE = "228";
export const TOGO_NSN_LENGTH = 8;

export type PhoneResult =
  | { ok: true; national: string; international: string; display: string }
  | { ok: false; error: string };

export function normalizeTogoPhone(input: string): PhoneResult {
  const raw = (input ?? "").trim();
  if (!raw) return { ok: false, error: "Numéro manquant." };
  if (/[^\d\s+().-]/.test(raw)) return { ok: false, error: "Le numéro ne doit contenir que des chiffres." };

  let digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) {
    if (!digits.startsWith(TOGO_COUNTRY_CODE)) return { ok: false, error: "Seuls les numéros du Togo (+228) sont acceptés." };
    digits = digits.slice(3);
  } else if (digits.startsWith("00228")) {
    digits = digits.slice(5);
  } else if (digits.length === 11 && digits.startsWith(TOGO_COUNTRY_CODE)) {
    digits = digits.slice(3);
  }

  if (digits.length !== TOGO_NSN_LENGTH) {
    return { ok: false, error: "Un numéro togolais comporte 8 chiffres (ex. 90 12 34 56)." };
  }
  const display = digits.replace(/(\d{2})(?=\d)/g, "$1 ").trim();
  return { ok: true, national: digits, international: `${TOGO_COUNTRY_CODE}${digits}`, display: `+228 ${display}` };
}
