import "server-only";
import webpush from "web-push";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { notificationPreferences, pushSubscriptions, profiles } from "@/db/schema";

export type PushPayload = {
  title: string;
  body: string;
  href?: string | null;
  tag?: string;
  category?: "payments" | "activations" | "subscription" | "security";
};

const publicKey = (process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
const subject = (process.env.VAPID_SUBJECT || "mailto:contact@facturepro.tg").trim();

export function pushPublicKey(): string {
  return publicKey;
}

export function pushConfigured(): boolean {
  return Boolean(publicKey && privateKey);
}

let configured = false;
function configure(): boolean {
  if (!pushConfigured()) return false;
  if (!configured) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configured = true;
  }
  return true;
}

type StoredSubscription = { id: string; endpoint: string; p256dh: string; auth: string };

async function deliver(subscriptions: StoredSubscription[], payload: PushPayload): Promise<number> {
  if (!configure() || subscriptions.length === 0) return 0;
  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    href: payload.href ?? "/notifications",
    tag: payload.tag ?? payload.category ?? "facture-pro",
  });
  let sent = 0;
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          body,
          { TTL: 3600, urgency: "normal" },
        );
        sent++;
        await db
          .update(pushSubscriptions)
          .set({ failureCount: 0, lastSeenAt: sql`now()` })
          .where(eq(pushSubscriptions.id, sub.id))
          .catch(() => {});
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          // Abonnement expiré ou révoqué par le navigateur : on le supprime.
          await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id)).catch(() => {});
        } else {
          await db
            .update(pushSubscriptions)
            .set({ failureCount: sql`${pushSubscriptions.failureCount} + 1` })
            .where(and(eq(pushSubscriptions.id, sub.id), sql`${pushSubscriptions.failureCount} < 5`))
            .catch(() => {});
        }
      }
    }),
  );
  return sent;
}

/** Envoie une notification Push aux appareils d'un utilisateur. */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<number> {
  if (!pushConfigured()) return 0;
  const subs = await db
    .select({
      id: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth,
    })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId));
  return deliver(subs, payload);
}

/** Envoie une notification Push à tous les administrateurs abonnés. */
export async function sendPushToAdmins(payload: PushPayload): Promise<number> {
  if (!pushConfigured()) return 0;
  const categoryColumn =
    payload.category === "payments"
      ? notificationPreferences.payments
      : payload.category === "activations"
        ? notificationPreferences.activations
        : payload.category === "subscription"
          ? notificationPreferences.subscription
          : payload.category === "security"
            ? notificationPreferences.security
            : null;
  const subs = await db
    .select({
      id: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth,
    })
    .from(pushSubscriptions)
    .innerJoin(profiles, eq(profiles.userId, pushSubscriptions.userId))
    .leftJoin(notificationPreferences, eq(notificationPreferences.userId, pushSubscriptions.userId))
    .where(
      and(
        eq(profiles.role, "admin"),
        eq(profiles.status, "active"),
        or(isNull(notificationPreferences.userId), eq(notificationPreferences.push, true)),
        categoryColumn ? or(isNull(notificationPreferences.userId), eq(categoryColumn, true)) : undefined,
      ),
    );
  return deliver(subs, payload);
}

export type PushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh?: string; auth?: string };
  userAgent?: string;
};

/** Endpoint Push valide : HTTPS uniquement, longueur bornée, aucun espace. */
export function isValidPushEndpoint(value: string): boolean {
  return /^https:\/\/[^\s]{20,2000}$/.test(value);
}

const isEndpoint = isValidPushEndpoint;

export async function savePushSubscription(userId: string, input: PushSubscriptionInput): Promise<boolean> {
  const endpoint = String(input.endpoint ?? "").trim();
  const p256dh = String(input.keys?.p256dh ?? "").trim();
  const auth = String(input.keys?.auth ?? "").trim();
  if (!isEndpoint(endpoint) || p256dh.length < 16 || p256dh.length > 300 || auth.length < 8 || auth.length > 100) {
    return false;
  }
  await db
    .insert(pushSubscriptions)
    .values({
      userId,
      endpoint,
      p256dh,
      auth,
      userAgent: String(input.userAgent ?? "").slice(0, 300),
      lastSeenAt: sql`now()`,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId, p256dh, auth, userAgent: String(input.userAgent ?? "").slice(0, 300), lastSeenAt: sql`now()` },
    });
  return true;
}

/** Supprime un appareil précis, sans toucher aux autres appareils du compte. */
export async function removePushSubscription(userId: string, endpoint: string): Promise<boolean> {
  const value = String(endpoint ?? "").trim();
  if (!isEndpoint(value)) return false;
  const rows = await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, value)))
    .returning({ id: pushSubscriptions.id });
  return rows.length > 0;
}

export async function removeAllPushSubscriptions(userId: string): Promise<number> {
  const rows = await db
    .delete(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
    .returning({ id: pushSubscriptions.id });
  return rows.length;
}

export async function listPushDevices(userId: string) {
  return db
    .select({
      id: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      userAgent: pushSubscriptions.userAgent,
      createdAt: pushSubscriptions.createdAt,
      lastSeenAt: pushSubscriptions.lastSeenAt,
    })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
    .orderBy(sql`${pushSubscriptions.lastSeenAt} desc`);
}
