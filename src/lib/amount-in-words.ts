/**
 * Montant en toutes lettres (usage courant sur les factures en Afrique francophone :
 * « Arrêtée la présente facture à la somme de … francs CFA »).
 * Règles : orthographe traditionnelle avec traits d'union (vingt-et-un → « vingt et un »),
 * accords de « vingt » et « cent », « mille » invariable, « million(s) », « milliard(s) ».
 */
const UNITS = [
  "zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf",
  "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize",
  "dix-sept", "dix-huit", "dix-neuf",
];
const TENS = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];

function below100(n: number): string {
  if (n < 20) return UNITS[n];
  const t = Math.floor(n / 10);
  const u = n % 10;
  if (t === 7 || t === 9) {
    const base = t === 7 ? "soixante" : "quatre-vingt";
    const rest = 10 + u;
    const sep = t === 7 && u === 1 ? " et " : "-";
    return `${base}${sep}${UNITS[rest]}`;
  }
  if (t === 8) return u === 0 ? "quatre-vingts" : `quatre-vingt-${UNITS[u]}`;
  if (u === 0) return TENS[t];
  if (u === 1) return `${TENS[t]} et un`;
  return `${TENS[t]}-${UNITS[u]}`;
}

/** 0-999. `final` : le groupe termine le nombre (accord de « cent » / « vingts »). */
function below1000(n: number, final: boolean): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  let out = "";
  if (h > 0) {
    out = h === 1 ? "cent" : `${UNITS[h]} cent${r === 0 && final ? "s" : ""}`;
  }
  if (r > 0) {
    let rest = below100(r);
    if (!final && rest.endsWith("quatre-vingts")) rest = rest.slice(0, -1);
    out = out ? `${out} ${rest}` : rest;
  }
  return out;
}

export function numberToFrenchWords(value: number): string {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return "zéro";
  const parts: string[] = [];
  const billions = Math.floor(n / 1e9);
  n %= 1e9;
  const millions = Math.floor(n / 1e6);
  n %= 1e6;
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;

  if (billions) parts.push(`${below1000(billions, true)} milliard${billions > 1 ? "s" : ""}`);
  if (millions) parts.push(`${below1000(millions, true)} million${millions > 1 ? "s" : ""}`);
  if (thousands) parts.push(thousands === 1 ? "mille" : `${below1000(thousands, false)} mille`);
  if (rest) parts.push(below1000(rest, true));
  return parts.join(" ");
}

export function amountInWordsFCFA(value: number): string {
  const n = Math.round(value);
  const words = numberToFrenchWords(n);
  // « de » devant million(s)/milliard(s) quand ils terminent le nombre
  const needsDe = /(million|milliard)s?$/.test(words);
  return `${words}${needsDe ? " de" : ""} francs CFA`;
}
