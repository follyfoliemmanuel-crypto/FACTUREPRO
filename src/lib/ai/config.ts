import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { appBaseUrl } from "@/lib/auth/base-url";
import type { AiSettings } from "./types";

/**
 * Configuration de l'assistant IA.
 *
 * Ordre de priorité : réglage enregistré par un administrateur (table
 * fp.app_settings, clé « ai »), puis variables d'environnement, puis valeurs
 * sûres. La clé OpenRouter n'est JAMAIS stockée en base : elle reste dans les
 * variables d'environnement du serveur (Vercel).
 */

export const DEFAULT_PRIMARY_MODEL = "nvidia/nemotron-3.5-lightning:free";
export const DEFAULT_FALLBACK_MODEL = "google/gemma-4-26b-a4b-it:free";

export const DEFAULT_AI_SETTINGS: AiSettings = {
  enabled: true,
  primaryModel: DEFAULT_PRIMARY_MODEL,
  fallbackModel: DEFAULT_FALLBACK_MODEL,
  dailyQuotaPerUser: 40,
  perMinutePerUser: 5,
  dailyGlobalQuota: 500,
};

const MODEL_RE = /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._:-]+$/;

export function openRouterKey(): string | null {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  return key && key.length >= 20 ? key : null;
}

export function openRouterBaseUrl(): string {
  const raw = (process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1").trim().replace(/\/+$/, "");
  return /^https:\/\/[^\s]+$/.test(raw) ? raw : "https://openrouter.ai/api/v1";
}

export function openRouterSiteUrl(): string {
  const raw = process.env.OPENROUTER_SITE_URL?.trim() || process.env.NEXT_PUBLIC_SITE_URL?.trim();
  return (raw || appBaseUrl()).trim();
}

export function openRouterAppName(): string {
  return (process.env.OPENROUTER_APP_NAME || "FACTURE PRO").trim().slice(0, 80);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function safeModel(value: unknown, fallback: string): string {
  const v = typeof value === "string" ? value.trim() : "";
  return MODEL_RE.test(v) ? v.slice(0, 120) : fallback;
}

/** Normalise un réglage inconnu (base ou formulaire) vers une configuration valide. */
export function normalizeAiSettings(raw: Partial<Record<keyof AiSettings, unknown>>): AiSettings {
  return {
    enabled: raw.enabled === undefined ? DEFAULT_AI_SETTINGS.enabled : raw.enabled === true,
    primaryModel: safeModel(
      raw.primaryModel ??
        process.env.OPENROUTER_MODEL ??
        process.env.OPENROUTER_PRIMARY_MODEL ??
        DEFAULT_PRIMARY_MODEL,
      DEFAULT_PRIMARY_MODEL,
    ),
    fallbackModel: safeModel(
      raw.fallbackModel ??
        process.env.OPENROUTER_FALLBACK_MODEL ??
        DEFAULT_FALLBACK_MODEL,
      DEFAULT_FALLBACK_MODEL,
    ),
    dailyQuotaPerUser: clampInt(raw.dailyQuotaPerUser, 1, 500, DEFAULT_AI_SETTINGS.dailyQuotaPerUser),
    perMinutePerUser: clampInt(raw.perMinutePerUser, 1, 30, DEFAULT_AI_SETTINGS.perMinutePerUser),
    dailyGlobalQuota: clampInt(raw.dailyGlobalQuota, 10, 20_000, DEFAULT_AI_SETTINGS.dailyGlobalQuota),
  };
}

/** Configuration active (base si un administrateur l'a enregistrée). */
export async function getAiSettings(): Promise<AiSettings> {
  try {
    const [row] = await db.select().from(appSettings).where(eq(appSettings.key, "ai"));
    const stored = (row?.value ?? {}) as Record<string, unknown>;
    return normalizeAiSettings({
      enabled: stored.enabled,
      primaryModel: stored.primaryModel,
      fallbackModel: stored.fallbackModel,
      dailyQuotaPerUser: stored.dailyQuotaPerUser,
      perMinutePerUser: stored.perMinutePerUser,
      dailyGlobalQuota: stored.dailyGlobalQuota,
    });
  } catch {
    // Base indisponible : on ne bloque pas l'application, on utilise les défauts.
    return normalizeAiSettings({});
  }
}
