export interface UnitOption { value: string; label: string; category: string }

export const UNIT_OPTIONS: UnitOption[] = [
  { value: "u", label: "Unité (u)", category: "Quantité" },
  { value: "pc", label: "Pièce (pc)", category: "Quantité" },
  { value: "kg", label: "Kilogramme (kg)", category: "Poids" },
  { value: "g", label: "Gramme (g)", category: "Poids" },
  { value: "t", label: "Tonne (t)", category: "Poids" },
  { value: "L", label: "Litre (L)", category: "Volume" },
  { value: "ml", label: "Millilitre (ml)", category: "Volume" },
  { value: "m3", label: "Mètre cube (m³)", category: "Volume" },
  { value: "m", label: "Mètre (m)", category: "Longueur" },
  { value: "cm", label: "Centimètre (cm)", category: "Longueur" },
  { value: "km", label: "Kilomètre (km)", category: "Longueur" },
  { value: "m2", label: "Mètre carré (m²)", category: "Surface" },
  { value: "ha", label: "Hectare (ha)", category: "Surface" },
  { value: "carton", label: "Carton", category: "Conditionnement" },
  { value: "paquet", label: "Paquet", category: "Conditionnement" },
  { value: "sac", label: "Sac", category: "Conditionnement" },
  { value: "boite", label: "Boîte", category: "Conditionnement" },
  { value: "rouleau", label: "Rouleau", category: "Conditionnement" },
  { value: "h", label: "Heure (h)", category: "Temps" },
  { value: "jour", label: "Jour", category: "Temps" },
  { value: "mois", label: "Mois", category: "Temps" },
  { value: "forfait", label: "Forfait", category: "Service" },
];

export const DEFAULT_UNIT = "u";

export const UNIT_DISPLAY: Record<string, string> = {
  u: "u",
  pc: "pc",
  kg: "kg",
  g: "g",
  t: "t",
  L: "L",
  ml: "ml",
  m3: "m³",
  m: "m",
  cm: "cm",
  km: "km",
  m2: "m²",
  ha: "ha",
  h: "h",
};

export function unitDisplay(raw: unknown): string {
  const value = String(raw ?? "").trim() || DEFAULT_UNIT;
  return UNIT_DISPLAY[value] ?? value;
}

export function normalizeUnit(raw: unknown): string {
  const s = String(raw ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  if (!s) return DEFAULT_UNIT;
  // Display conveniences while storing stable values for built-ins.
  const aliases: Record<string, string> = {
    "unité": "u", "unite": "u", "pièce": "pc", "piece": "pc", "mètre": "m", "metre": "m",
    "mètre carré": "m2", "metre carre": "m2", "m²": "m2", "mètre cube": "m3", "m³": "m3",
    "kilogramme": "kg", "litre": "L", "heure": "h", "feuilles": "pc", "feuille": "pc", "sacs": "sac",
  };
  return aliases[s.toLowerCase()] ?? s;
}
