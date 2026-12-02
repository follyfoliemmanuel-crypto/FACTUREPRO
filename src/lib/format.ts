/**
 * Formats d'affichage. Implémentation manuelle (pas d'Intl) pour obtenir exactement
 * le même rendu à l'écran, sur le serveur et dans le PDF : Intl insère une espace
 * fine insécable (U+202F) absente des polices standard du PDF.
 */
const NBSP = " ";

export function formatAmount(value: number): string {
  const n = Math.round(Number.isFinite(value) ? value : 0);
  const sign = n < 0 ? "-" : "";
  const s = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${sign}${s}`;
}

export function formatFCFA(value: number): string {
  return `${formatAmount(value)}${NBSP}FCFA`;
}

export function formatQuantity(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 100) / 100;
  const [int, dec] = rounded.toString().split(".");
  const intPart = int.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return dec ? `${intPart},${dec}` : intPart;
}

const MONTHS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

/** "2026-12-02" -> "2 décembre 2026" (sans décalage de fuseau). */
export function formatDateLong(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  const day = Number(m[3]);
  return `${day === 1 ? "1er" : day} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

export function todayIso(now = new Date()): string {
  const y = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${mo}-${d}`;
}

/** Saisie utilisateur "15 000" / "15.000" / "15000" -> 15000. Retourne NaN si invalide. */
export function parseAmountInput(input: string): number {
  const cleaned = input.replace(/[\s  .]/g, "").replace(/fcfa/i, "");
  if (cleaned === "") return 0;
  if (!/^\d+$/.test(cleaned)) return NaN;
  return Number(cleaned);
}

/** Saisie quantité "2,5" ou "2.5". */
export function parseQuantityInput(input: string): number {
  const cleaned = input.replace(/\s/g, "").replace(",", ".");
  if (cleaned === "") return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return NaN;
  return Number(cleaned);
}
