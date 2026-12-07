import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiUsage } from "@/db/schema";
import { getAiSettings, openRouterKey } from "./config";
import type { AiScope, AiUsage } from "./types";

export interface QuotaState {
  allowed: boolean;
  /** Code court si refusé : permet d'afficher le bon message. */
  code?: "disabled" | "no_key" | "quota" | "rate";
  message?: string;
  usedToday: number;
  dailyLimit: number;
  remaining: number;
}

const DAY_START = sql`date_trunc('day', now())`;

/**
 * Vérifie l'activation, la disponibilité de la clé et les quotas AVANT tout
 * appel payant : rien n'est envoyé au fournisseur si la réponse est refusée.
 */
export async function checkAiQuota(userId: string): Promise<QuotaState> {
  const settings = await getAiSettings();
  if (!settings.enabled) {
    return {
      allowed: false,
      code: "disabled",
      message: "L'assistant IA est désactivé par l'administrateur. FACTURE PRO reste entièrement utilisable.",
      usedToday: 0,
      dailyLimit: settings.dailyQuotaPerUser,
      remaining: 0,
    };
  }
  if (!openRouterKey()) {
    return {
      allowed: false,
      code: "no_key",
      message: "L'assistant IA n'est pas encore configuré sur ce serveur (clé OpenRouter absente).",
      usedToday: 0,
      dailyLimit: settings.dailyQuotaPerUser,
      remaining: 0,
    };
  }

  const [mine] = await db
    .select({
      today: sql<number>`count(*)::int`,
      lastMinute: sql<number>`count(*) filter (where ${aiUsage.createdAt} >= now() - interval '1 minute')::int`,
    })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), gte(aiUsage.createdAt, DAY_START)));

  const [global] = await db
    .select({ today: sql<number>`count(*)::int` })
    .from(aiUsage)
    .where(gte(aiUsage.createdAt, DAY_START));

  const usedToday = mine?.today ?? 0;
  const remaining = Math.max(0, settings.dailyQuotaPerUser - usedToday);

  if ((mine?.lastMinute ?? 0) >= settings.perMinutePerUser) {
    return {
      allowed: false,
      code: "rate",
      message: "Vous envoyez des demandes trop rapidement. Patientez une minute avant de réessayer.",
      usedToday,
      dailyLimit: settings.dailyQuotaPerUser,
      remaining,
    };
  }
  if (usedToday >= settings.dailyQuotaPerUser) {
    return {
      allowed: false,
      code: "quota",
      message: `Quota IA du jour atteint (${settings.dailyQuotaPerUser} messages). Il se réinitialise à minuit ; votre abonnement et vos documents restent disponibles.`,
      usedToday,
      dailyLimit: settings.dailyQuotaPerUser,
      remaining: 0,
    };
  }
  if ((global?.today ?? 0) >= settings.dailyGlobalQuota) {
    return {
      allowed: false,
      code: "quota",
      message: "Le plafond quotidien de la plateforme est atteint pour préserver la gratuité. L'assistant revient demain.",
      usedToday,
      dailyLimit: settings.dailyQuotaPerUser,
      remaining,
    };
  }
  return { allowed: true, usedToday, dailyLimit: settings.dailyQuotaPerUser, remaining };
}

/** Enregistre une tentative (succès ou échec) pour les quotas et les statistiques. */
export async function recordAiUsage(input: {
  userId: string;
  scope: AiScope;
  model: string;
  ok: boolean;
  fallbackUsed?: boolean;
  usage?: AiUsage;
  latencyMs?: number;
  errorCode?: string;
}): Promise<void> {
  try {
    await db.insert(aiUsage).values({
      userId: input.userId,
      scope: input.scope,
      model: input.model.slice(0, 120),
      ok: input.ok,
      fallbackUsed: input.fallbackUsed === true,
      promptTokens: Math.max(0, Math.round(input.usage?.promptTokens ?? 0)),
      completionTokens: Math.max(0, Math.round(input.usage?.completionTokens ?? 0)),
      latencyMs: Math.max(0, Math.round(input.latencyMs ?? 0)),
      errorCode: input.errorCode?.slice(0, 60) ?? null,
    });
  } catch (e) {
    // Ne jamais bloquer une réponse à cause d'une statistique.
    console.warn("[ai] statistique non enregistrée :", e instanceof Error ? e.name : "unknown");
  }
}
