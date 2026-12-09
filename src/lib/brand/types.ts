export type DocumentStyleId =
  | "classique"
  | "moderne"
  | "elegant"
  | "compact"
  | "audace"
  | "editorial"
  | "contraste"
  | "douceur"
  | "cadre"
  | "signature"
  | "minimaliste"
  | "corporate"
  | "boutique"
  | "atelier"
  | "artisan"
  | "btp"
  | "tech";
export type BrandMode = "auto" | "custom";
export type BackgroundKind = "transparent" | "white" | "solid" | "none";

/** Une couleur issue du regroupement des pixels du logo. */
export interface ExtractedColor {
  hex: string;
  /** Part de la couleur dans le logo (0-1), fond exclu. */
  share: number;
  L: number;
  C: number;
  h: number;
}

export interface ColorAnalysis {
  colors: ExtractedColor[];
  background: BackgroundKind;
  backgroundHex: string | null;
  isMonochrome: boolean;
  sampledPixels: number;
  transparentRatio: number;
}

export interface RoleColors {
  primary: string;
  secondary: string;
  accent: string;
}

/** Palette complète utilisée par les documents (aucune couleur codée en dur ailleurs). */
export interface BrandPalette extends RoleColors {
  /** Couleur primaire ajustée pour les aplats portant du texte. */
  primaryFill: string;
  onPrimary: string;
  /** Primaire utilisable comme couleur de texte sur le fond. */
  primaryText: string;
  secondaryText: string;
  accentText: string;
  tableHeaderBg: string;
  tableHeaderText: string;
  boxBg: string;
  boxBorder: string;
  totalBg: string;
  totalText: string;
  text: string;
  textMuted: string;
  border: string;
  background: string;
}

export interface ManualColors {
  primary?: string;
  secondary?: string;
  accent?: string;
  total?: string;
  background?: string;
  title?: string;
  table?: string;
  border?: string;
}

export interface ContrastCheck {
  label: string;
  fg: string;
  bg: string;
  ratio: number;
  min: number;
  ok: boolean;
}

export interface DocumentTheme {
  id: DocumentStyleId;
  name: string;
  description: string;
  palette: BrandPalette;
  fonts: { heading: string; headingBold: string; body: string; bodyBold: string };
  header: "structured" | "band" | "minimal" | "split" | "stamp" | "masthead" | "duo" | "blueprint";
  title: { color: string; size: number; letterSpacing: number; uppercase: boolean };
  accentBar: { color: string; height: number } | null;
  table: {
    headerBg: string | null;
    headerText: string;
    headerBorder: string;
    rowAltBg: string | null;
    rowBorder: string;
    borderWidth: number;
  };
  box: { bg: string | null; border: string; borderWidth: number; radius: number; labelColor: string };
  total: {
    variant: "filled" | "block" | "lines";
    bg: string | null;
    text: string;
    label: string;
    rule: string;
  };
  pagePadding: number;
  sectionGap: number;
}

/** Préférences de marque enregistrées (colonne fp.profiles.brand). */
export interface BrandSettings {
  version: 1;
  analysis: ColorAnalysis | null;
  /** Indice de variante utilisé par « Régénérer les propositions ». */
  variant: number;
  autoRoles: RoleColors;
  mode: BrandMode;
  manual: ManualColors;
  sameStyleForBoth: boolean;
  quoteStyle: DocumentStyleId;
  invoiceStyle: DocumentStyleId;
}
