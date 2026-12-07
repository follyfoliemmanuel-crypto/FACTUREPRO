"use server";
import { revalidatePath } from "next/cache";
import { adminOrNull } from "@/lib/auth/session";
import { askAdminAssistant } from "@/lib/ai/service";
import { deleteConversation, saveAiSettings } from "@/lib/data/ai";
import type { AiSettings } from "@/lib/ai/types";

/**
 * Actions du Super Admin. `adminOrNull()` relit le rôle ET vérifie que la 2FA a
 * été validée sur cette session, à chaque appel.
 */
const DENIED = { ok: false as const, code: "denied", message: "Session admin expirée : reconnectez-vous." };

export async function sendAdminMessageAction(input: {
  conversationId?: string | null;
  question: string;
}): Promise<Awaited<ReturnType<typeof askAdminAssistant>> | typeof DENIED> {
  const me = await adminOrNull();
  if (!me) return DENIED;
  return askAdminAssistant({
    adminId: me.user.id,
    question: String(input.question ?? "").slice(0, 2_000),
    conversationId: input.conversationId ?? null,
  });
}

export async function deleteAdminConversationAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const me = await adminOrNull();
  if (!me) return { ok: false, error: "Session expirée." };
  const ok = await deleteConversation(me.user.id, "admin", id);
  if (ok) revalidatePath("/admin/assistant");
  return ok ? { ok } : { ok: false, error: "Conversation introuvable." };
}

export async function saveAiSettingsAction(
  input: Partial<Record<keyof AiSettings, unknown>>,
): Promise<{ ok: true; settings: AiSettings } | { ok: false; error: string }> {
  const me = await adminOrNull();
  if (!me) return { ok: false, error: "Session admin expirée : reconnectez-vous." };
  try {
    const settings = await saveAiSettings(me.user.id, {
      enabled: input.enabled,
      primaryModel: input.primaryModel,
      fallbackModel: input.fallbackModel,
      dailyQuotaPerUser: input.dailyQuotaPerUser,
      perMinutePerUser: input.perMinutePerUser,
      dailyGlobalQuota: input.dailyGlobalQuota,
    });
    revalidatePath("/admin/ia");
    revalidatePath("/assistant");
    return { ok: true, settings };
  } catch (e) {
    console.error("[ai] enregistrement des réglages impossible :", e instanceof Error ? e.name : "unknown");
    return { ok: false, error: "Enregistrement impossible. Réessayez." };
  }
}
