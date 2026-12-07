/** Types partagés de l'assistant IA (aucune clé, aucun secret). */

export type AiScope = "business" | "admin" | "document";

export interface AiSettings {
  /** Interrupteur général : false remet FACTURE PRO en mode 100 % classique. */
  enabled: boolean;
  primaryModel: string;
  fallbackModel: string;
  /** Messages IA autorisés par entreprise et par jour. */
  dailyQuotaPerUser: number;
  /** Messages IA autorisés par entreprise et par minute. */
  perMinutePerUser: number;
  /** Plafond global quotidien, toutes entreprises confondues (protège la clé). */
  dailyGlobalQuota: number;
}

export interface AiUsage {
  promptTokens: number;
  completionTokens: number;
}

export type ChatRole = "system" | "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export type AiFailureCode =
  | "disabled"
  | "no_key"
  | "quota"
  | "rate"
  | "timeout"
  | "auth"
  | "credits"
  | "rate_limit"
  | "provider"
  | "invalid_response"
  | "network";

export interface AiFailure {
  ok: false;
  code: AiFailureCode;
  /** Message destiné à l'utilisateur (français, sans détail technique). */
  message: string;
}

export interface AiSuccess {
  ok: true;
  text: string;
  model: string;
  fallbackUsed: boolean;
  usage: AiUsage;
  latencyMs: number;
}

export type AiResult = AiSuccess | AiFailure;

/** Brouillon proposé par l'IA pour un devis / une facture (jamais enregistré seul). */
export interface DocumentSuggestion {
  client: { name: string; phone: string; neighborhood: string };
  items: { description: string; quantity: number; unitPrice: number }[];
  discount: number;
  notes: string;
}
