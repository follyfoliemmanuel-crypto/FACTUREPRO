import "server-only";
import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiConversations, aiMessages, aiUsage, appSettings } from "@/db/schema";
import { audit } from "./audit";
import { getAiSettings, normalizeAiSettings } from "@/lib/ai/config";
import type { AiSettings } from "@/lib/ai/types";

/** Historique de l'assistant, strictement limité au propriétaire (userId serveur). */

export interface ConversationRow {
  id: string;
  title: string;
  updatedAt: Date;
}

export async function listConversations(userId: string, scope: "business" | "admin", limit = 30): Promise<ConversationRow[]> {
  return db
    .select({ id: aiConversations.id, title: aiConversations.title, updatedAt: aiConversations.updatedAt })
    .from(aiConversations)
    .where(and(eq(aiConversations.userId, userId), eq(aiConversations.scope, scope)))
    .orderBy(desc(aiConversations.updatedAt))
    .limit(limit);
}

/** Crée une conversation et renvoie son identifiant. */
export async function createConversation(userId: string, scope: "business" | "admin", title: string): Promise<string> {
  const [row] = await db
    .insert(aiConversations)
    .values({ userId, scope, title: title.slice(0, 120) || "Nouvelle conversation" })
    .returning({ id: aiConversations.id });
  return row.id;
}

/** Vérifie que la conversation appartient bien à l'utilisateur ET au bon espace. */
export async function ownsConversation(
  userId: string,
  scope: "business" | "admin",
  conversationId: string,
): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return false;
  const [row] = await db
    .select({ id: aiConversations.id })
    .from(aiConversations)
    .where(
      and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, userId), eq(aiConversations.scope, scope)),
    );
  return Boolean(row);
}

export interface MessageRow {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: Date;
}

export async function listMessages(conversationId: string, limit = 40): Promise<MessageRow[]> {
  const rows = await db
    .select({ id: aiMessages.id, role: aiMessages.role, content: aiMessages.content, createdAt: aiMessages.createdAt })
    .from(aiMessages)
    .where(eq(aiMessages.conversationId, conversationId))
    .orderBy(desc(aiMessages.createdAt))
    .limit(limit);
  return rows.reverse();
}

export async function appendMessage(
  conversationId: string,
  role: "user" | "assistant",
  content: string,
  model?: string | null,
): Promise<void> {
  await db.insert(aiMessages).values({ conversationId, role, content: content.slice(0, 20_000), model: model ?? null });
  await db.update(aiConversations).set({ updatedAt: sql`now()` }).where(eq(aiConversations.id, conversationId));
}

export async function deleteConversation(userId: string, scope: "business" | "admin", id: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const rows = await db
    .delete(aiConversations)
    .where(and(eq(aiConversations.id, id), eq(aiConversations.userId, userId), eq(aiConversations.scope, scope)))
    .returning({ id: aiConversations.id });
  return rows.length > 0;
}

// --- Administration de l'IA --------------------------------------------------

export async function saveAiSettings(adminId: string, input: Partial<Record<keyof AiSettings, unknown>>): Promise<AiSettings> {
  const current = await getAiSettings();
  // Un champ absent garde sa valeur actuelle (on ne réécrit pas tout depuis le navigateur).
  const next = normalizeAiSettings({
    enabled: input.enabled === undefined ? current.enabled : input.enabled,
    primaryModel: input.primaryModel === undefined ? current.primaryModel : input.primaryModel,
    fallbackModel: input.fallbackModel === undefined ? current.fallbackModel : input.fallbackModel,
    dailyQuotaPerUser: input.dailyQuotaPerUser === undefined ? current.dailyQuotaPerUser : input.dailyQuotaPerUser,
    perMinutePerUser: input.perMinutePerUser === undefined ? current.perMinutePerUser : input.perMinutePerUser,
    dailyGlobalQuota: input.dailyGlobalQuota === undefined ? current.dailyGlobalQuota : input.dailyGlobalQuota,
  });
  await db
    .insert(appSettings)
    .values({ key: "ai", value: next as unknown as Record<string, unknown> })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: next as unknown as Record<string, unknown>, updatedAt: sql`now()` } });
  await audit(adminId, "ai.settings", null, {
    enabled: next.enabled,
    primaryModel: next.primaryModel,
    fallbackModel: next.fallbackModel,
    dailyQuotaPerUser: next.dailyQuotaPerUser,
  });
  return next;
}

export interface AiUsageStats {
  today: { calls: number; errors: number; tokens: number; fallbacks: number };
  week: { calls: number; errors: number; tokens: number };
  month: { calls: number; errors: number; tokens: number };
  byModel: { model: string; calls: number; errors: number; tokens: number }[];
  byDay: { day: string; calls: number; errors: number }[];
  byScope: { scope: string; calls: number }[];
  recentErrors: { id: number; code: string | null; model: string; scope: string; user: string | null; createdAt: Date }[];
}

export async function aiUsageStats(): Promise<AiUsageStats> {
  const [today, week, month, byModel, byDay, byScope, errors] = await Promise.all([
    db
      .select({
        calls: count(),
        errors: sql<number>`count(*) filter (where not ${aiUsage.ok})::int`,
        tokens: sql<number>`coalesce(sum(${aiUsage.promptTokens} + ${aiUsage.completionTokens}),0)::int`,
        fallbacks: sql<number>`count(*) filter (where ${aiUsage.fallbackUsed})::int`,
      })
      .from(aiUsage)
      .where(gte(aiUsage.createdAt, sql`date_trunc('day', now())`)),
    db
      .select({
        calls: count(),
        errors: sql<number>`count(*) filter (where not ${aiUsage.ok})::int`,
        tokens: sql<number>`coalesce(sum(${aiUsage.promptTokens} + ${aiUsage.completionTokens}),0)::int`,
      })
      .from(aiUsage)
      .where(gte(aiUsage.createdAt, sql`now() - interval '7 days'`)),
    db
      .select({
        calls: count(),
        errors: sql<number>`count(*) filter (where not ${aiUsage.ok})::int`,
        tokens: sql<number>`coalesce(sum(${aiUsage.promptTokens} + ${aiUsage.completionTokens}),0)::int`,
      })
      .from(aiUsage)
      .where(gte(aiUsage.createdAt, sql`now() - interval '30 days'`)),
    db
      .select({
        model: aiUsage.model,
        calls: count(),
        errors: sql<number>`count(*) filter (where not ${aiUsage.ok})::int`,
        tokens: sql<number>`coalesce(sum(${aiUsage.promptTokens} + ${aiUsage.completionTokens}),0)::int`,
      })
      .from(aiUsage)
      .where(gte(aiUsage.createdAt, sql`now() - interval '30 days'`))
      .groupBy(aiUsage.model)
      .orderBy(desc(count()))
      .limit(12),
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${aiUsage.createdAt}), 'DD/MM')`,
        calls: count(),
        errors: sql<number>`count(*) filter (where not ${aiUsage.ok})::int`,
      })
      .from(aiUsage)
      .where(gte(aiUsage.createdAt, sql`now() - interval '14 days'`))
      .groupBy(sql`date_trunc('day', ${aiUsage.createdAt})`)
      .orderBy(sql`date_trunc('day', ${aiUsage.createdAt})`),
    db
      .select({ scope: aiUsage.scope, calls: count() })
      .from(aiUsage)
      .where(gte(aiUsage.createdAt, sql`now() - interval '30 days'`))
      .groupBy(aiUsage.scope),
    db
      .select({
        id: aiUsage.id,
        code: aiUsage.errorCode,
        model: aiUsage.model,
        scope: aiUsage.scope,
        user: aiUsage.userId,
        createdAt: aiUsage.createdAt,
      })
      .from(aiUsage)
      .where(eq(aiUsage.ok, false))
      .orderBy(desc(aiUsage.createdAt))
      .limit(12),
  ]);

  const one = <T>(rows: T[]): T | undefined => rows[0];
  const t = one(today);
  const w = one(week);
  const mo = one(month);
  return {
    today: { calls: Number(t?.calls ?? 0), errors: t?.errors ?? 0, tokens: t?.tokens ?? 0, fallbacks: t?.fallbacks ?? 0 },
    week: { calls: Number(w?.calls ?? 0), errors: w?.errors ?? 0, tokens: w?.tokens ?? 0 },
    month: { calls: Number(mo?.calls ?? 0), errors: mo?.errors ?? 0, tokens: mo?.tokens ?? 0 },
    byModel: byModel.map((r) => ({ model: r.model || "—", calls: Number(r.calls), errors: r.errors, tokens: r.tokens })),
    byDay: byDay.map((r) => ({ day: r.day, calls: Number(r.calls), errors: r.errors })),
    byScope: byScope.map((r) => ({ scope: r.scope, calls: Number(r.calls) })),
    recentErrors: errors,
  };
}
