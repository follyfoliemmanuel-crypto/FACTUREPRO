"use server";
import { revalidatePath } from "next/cache";
import { userWithAccessOrNull } from "@/lib/auth/session";
import { askBusinessAssistant, suggestDocument } from "@/lib/ai/service";
import { deleteConversation } from "@/lib/data/ai";

/**
 * Actions de l'assistant IA côté entreprise. L'identifiant de l'entreprise
 * vient de la session serveur ; jamais du navigateur.
 */
const DENIED = { ok: false as const, code: "denied", message: "Session expirée ou abonnement inactif. Rechargez la page." };

export async function sendBusinessMessageAction(input: {
  conversationId?: string | null;
  question: string;
}): Promise<Awaited<ReturnType<typeof askBusinessAssistant>> | typeof DENIED> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  return askBusinessAssistant({
    userId: me.user.id,
    question: String(input.question ?? "").slice(0, 2_000),
    conversationId: input.conversationId ?? null,
  });
}

export async function deleteBusinessConversationAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return { ok: false, error: "Session expirée." };
  const ok = await deleteConversation(me.user.id, "business", id);
  if (ok) revalidatePath("/assistant");
  return ok ? { ok } : { ok: false, error: "Conversation introuvable." };
}

export async function draftDocumentAction(input: {
  prompt: string;
  type: "devis" | "facture";
}): Promise<Awaited<ReturnType<typeof suggestDocument>> | typeof DENIED> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  return suggestDocument({
    userId: me.user.id,
    prompt: String(input.prompt ?? "").slice(0, 2_000),
    type: input.type === "facture" ? "facture" : "devis",
  });
}
