import "server-only";
import { openRouterAppName, openRouterBaseUrl, openRouterKey, openRouterSiteUrl } from "./config";
import type { AiFailure, AiFailureCode, AiResult, ChatMessage } from "./types";

/**
 * Appel unique à l'API compatible OpenAI d'OpenRouter.
 *
 * - délai maximal strict (aucune requête ne peut bloquer une page) ;
 * - bascule automatique vers le modèle secondaire ;
 * - aucune clé, aucun prompt et aucune réponse ne sont écrits dans les logs ;
 * - réponse normalisée (texte + consommation).
 */

const PRIMARY_TIMEOUT_MS = 35_000;
const FALLBACK_TIMEOUT_MS = 30_000;

interface OpenRouterResponse {
  choices?: { message?: { content?: unknown } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: unknown; code?: unknown };
}

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === "object" && "text" in part ? String((part as { text: unknown }).text ?? "") : ""))
      .join("");
  }
  return "";
}

function failure(code: AiFailureCode, message: string): AiFailure {
  return { ok: false, code, message };
}

function mapStatus(status: number): AiFailure {
  if (status === 401 || status === 403) {
    return failure("auth", "L'assistant IA n'est pas autorisé côté serveur. Prévenez l'administrateur.");
  }
  if (status === 402) {
    return failure("credits", "Le crédit du fournisseur IA est épuisé. L'assistant revient dès que le quota gratuit est renouvelé.");
  }
  if (status === 429) {
    return failure("rate_limit", "Trop de demandes envoyées au fournisseur IA. Réessayez dans une minute.");
  }
  return failure("provider", "Le fournisseur IA est momentanément indisponible. Réessayez dans quelques instants.");
}

async function callModel(
  model: string,
  messages: ChatMessage[],
  opts: { maxTokens: number; temperature: number; timeoutMs: number; json: boolean },
): Promise<AiResult> {
  const key = openRouterKey();
  if (!key) return failure("no_key", "L'assistant IA n'est pas encore configuré sur ce serveur.");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  const started = Date.now();
  try {
    const res = await fetch(`${openRouterBaseUrl()}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": openRouterSiteUrl(),
        "X-Title": openRouterAppName(),
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: opts.temperature,
        max_tokens: opts.maxTokens,
        // Certains modèles gratuits « raisonnent » avant de répondre et
        // consommeraient tout le quota sans produire de texte : effort minimal
        // et raisonnement exclu de la réponse.
        reasoning: { effort: "low", exclude: true },
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) return mapStatus(res.status);

    const data = (await res.json()) as OpenRouterResponse;
    if (data.error) {
      const code = typeof data.error.code === "number" ? data.error.code : 0;
      if (code === 429) return mapStatus(429);
      if (code === 402) return mapStatus(402);
      return failure("provider", "Le fournisseur IA a renvoyé une erreur. Réessayez dans un instant.");
    }

    const text = textOf(data.choices?.[0]?.message?.content).trim();
    if (!text) return failure("invalid_response", "Réponse vide du fournisseur IA. Réessayez.");

    return {
      ok: true,
      text,
      model,
      fallbackUsed: false,
      usage: {
        promptTokens: Math.max(0, Math.round(Number(data.usage?.prompt_tokens) || 0)),
        completionTokens: Math.max(0, Math.round(Number(data.usage?.completion_tokens) || 0)),
      },
      latencyMs: Date.now() - started,
    };
  } catch (e) {
    const aborted = e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError");
    // Seul le type d'erreur est journalisé : jamais le contenu échangé.
    console.warn("[ai] appel OpenRouter en échec :", aborted ? "timeout" : e instanceof Error ? e.name : "network");
    return aborted
      ? failure("timeout", "Le fournisseur IA met trop de temps à répondre. Réessayez dans un instant.")
      : failure("network", "Connexion au fournisseur IA impossible. Vérifiez votre réseau puis réessayez.");
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tente le modèle principal, puis le modèle de secours (une seule fois chacun).
 * `preferred` / `fallback` viennent de la configuration serveur.
 */
export async function chatWithFallback(
  messages: ChatMessage[],
  models: { primary: string; fallback: string },
  opts: { maxTokens?: number; temperature?: number; json?: boolean } = {},
): Promise<AiResult> {
  const common = {
    maxTokens: opts.maxTokens ?? 1_200,
    temperature: opts.temperature ?? 0.3,
    json: opts.json === true,
  };

  const primary = await callModel(models.primary, messages, { ...common, timeoutMs: PRIMARY_TIMEOUT_MS });
  if (primary.ok) return primary;

  // Bascule si le modèle principal est indisponible/limité (429) ou en timeout/réseau :
  // on tente le modèle secondaire. Les erreurs globales (clé/autorisation/crédit) sont renvoyées.
  if (primary.code === "auth" || primary.code === "credits" || primary.code === "no_key") {
    return primary;
  }
  if (!models.fallback || models.fallback === models.primary) return primary;

  const secondary = await callModel(models.fallback, messages, { ...common, timeoutMs: FALLBACK_TIMEOUT_MS });
  if (secondary.ok) return { ...secondary, fallbackUsed: true };

  // Priorité au message utile : si le principal était 429/timeout/réseau, il explique mieux l'état.
  if (primary.code === "rate_limit" || primary.code === "timeout" || primary.code === "network") return primary;
  return secondary;
}
