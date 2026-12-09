"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import {
  getNotificationPreferences,
  saveNotificationPreferences,
  type NotificationPreferences,
} from "@/lib/data/notifications";
import {
  pushConfigured,
  removeAllPushSubscriptions,
  removePushSubscription,
  savePushSubscription,
  sendPushToUser,
} from "@/lib/push";

const bool = (value: unknown): boolean | undefined => (typeof value === "boolean" ? value : undefined);

export async function getNotificationSettingsAction() {
  const { user } = await requireUser("/parametres");
  return getNotificationPreferences(user.id);
}

export async function saveNotificationPreferencesAction(
  input: Partial<NotificationPreferences>,
): Promise<{ ok: boolean; error?: string; preferences?: NotificationPreferences }> {
  const { user } = await requireUser("/parametres");
  try {
    const preferences = await saveNotificationPreferences(user.id, {
      inApp: bool(input?.inApp),
      push: bool(input?.push),
      payments: bool(input?.payments),
      activations: bool(input?.activations),
      subscription: bool(input?.subscription),
      security: bool(input?.security),
    });
    revalidatePath("/parametres");
    revalidatePath("/notifications");
    return { ok: true, preferences };
  } catch {
    return { ok: false, error: "Préférences non enregistrées. Réessayez." };
  }
}

export async function subscribePushAction(input: {
  endpoint: string;
  keys: { p256dh?: string; auth?: string };
  userAgent?: string;
}): Promise<{ ok: boolean; error?: string; configured: boolean }> {
  const { user } = await requireUser("/parametres");
  const saved = await savePushSubscription(user.id, input);
  if (!saved) return { ok: false, error: "Abonnement de notification invalide.", configured: pushConfigured() };
  revalidatePath("/parametres");
  return { ok: true, configured: pushConfigured() };
}

export async function unsubscribePushAction(endpoint: string): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requireUser("/parametres");
  const removed = await removePushSubscription(user.id, endpoint);
  revalidatePath("/parametres");
  return removed ? { ok: true } : { ok: false, error: "Appareil introuvable." };
}

export async function unsubscribeAllPushAction(): Promise<{ ok: boolean }> {
  const { user } = await requireUser("/parametres");
  await removeAllPushSubscriptions(user.id);
  revalidatePath("/parametres");
  return { ok: true };
}

export async function sendTestPushAction(): Promise<{ ok: boolean; error?: string; sent?: number }> {
  const { user } = await requireUser("/parametres");
  if (!pushConfigured()) {
    return { ok: false, error: "Les notifications Push ne sont pas encore configurées sur le serveur (clés VAPID)." };
  }
  const sent = await sendPushToUser(user.id, {
    title: "Test FACTURE PRO",
    body: "Bravo, les notifications de votre compte fonctionnent sur cet appareil.",
    href: "/notifications",
    tag: "test",
  }).catch(() => 0);
  if (!sent) return { ok: false, error: "Aucun appareil abonné n'a reçu le test. Activez les notifications sur cet appareil d'abord." };
  return { ok: true, sent };
}
