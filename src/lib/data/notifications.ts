import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { adminNotificationReads, notificationPreferences, notifications, user } from "@/db/schema";
import { sendPushToAdmins, sendPushToUser } from "@/lib/push";

export type NotificationCategory = "payments" | "activations" | "subscription" | "security";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Catégorie de préférence associée à un type de notification. */
export function notificationCategory(type: string): NotificationCategory | null {
  if (type.startsWith("payment")) return "payments";
  if (type.startsWith("activation") || type.startsWith("code")) return "activations";
  if (type.startsWith("subscription")) return "subscription";
  if (type.startsWith("security") || type.startsWith("login") || type.startsWith("mfa")) return "security";
  return null;
}

export type NotificationPreferences = {
  inApp: boolean;
  push: boolean;
  payments: boolean;
  activations: boolean;
  subscription: boolean;
  security: boolean;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  inApp: true,
  push: true,
  payments: true,
  activations: true,
  subscription: true,
  security: true,
};

export async function getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
  const [row] = await db
    .select({
      inApp: notificationPreferences.inApp,
      push: notificationPreferences.push,
      payments: notificationPreferences.payments,
      activations: notificationPreferences.activations,
      subscription: notificationPreferences.subscription,
      security: notificationPreferences.security,
    })
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId));
  return row ?? { ...DEFAULT_NOTIFICATION_PREFERENCES };
}

export async function saveNotificationPreferences(
  userId: string,
  input: Partial<NotificationPreferences>,
): Promise<NotificationPreferences> {
  // Fusion avec les préférences existantes : une case non transmise ne réactive
  // jamais silencieusement une catégorie que l'utilisateur avait désactivée.
  const current = await getNotificationPreferences(userId);
  const next: NotificationPreferences = {
    inApp: typeof input.inApp === "boolean" ? input.inApp : current.inApp,
    push: typeof input.push === "boolean" ? input.push : current.push,
    payments: typeof input.payments === "boolean" ? input.payments : current.payments,
    activations: typeof input.activations === "boolean" ? input.activations : current.activations,
    subscription: typeof input.subscription === "boolean" ? input.subscription : current.subscription,
    security: typeof input.security === "boolean" ? input.security : current.security,
  };
  await db
    .insert(notificationPreferences)
    .values({ userId, ...next, updatedAt: sql`now()` })
    .onConflictDoUpdate({
      target: notificationPreferences.userId,
      set: { ...next, updatedAt: sql`now()` },
    });
  return next;
}

/** Une préférence désactivée pour cette catégorie bloque-t-elle l'envoi ? */
export function isNotificationAllowed(prefs: NotificationPreferences, type: string): boolean {
  const category = notificationCategory(type);
  return category ? prefs[category] : true;
}

const allowedByPreferences = isNotificationAllowed;

export type UserNotification = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string | null;
  metadata: Record<string, unknown>;
  readAt: Date | null;
  createdAt: Date;
};

export async function listUserNotifications(userId: string, limit = 50): Promise<UserNotification[]> {
  const rows = await db
    .select({
      id: notifications.id,
      type: notifications.type,
      title: notifications.title,
      body: notifications.body,
      href: notifications.href,
      metadata: notifications.metadata,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .where(and(eq(notifications.scope, "user"), eq(notifications.userId, userId)))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
  return rows as UserNotification[];
}

export async function countUnreadUserNotifications(userId: string): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.scope, "user"), eq(notifications.userId, userId), isNull(notifications.readAt)));
  return r?.n ?? 0;
}

export async function markUserNotificationRead(userId: string, notificationId: string): Promise<boolean> {
  if (!isUuid(notificationId)) return false;
  const rows = await db
    .update(notifications)
    .set({ readAt: sql`now()` })
    .where(and(eq(notifications.id, notificationId), eq(notifications.scope, "user"), eq(notifications.userId, userId), isNull(notifications.readAt)))
    .returning({ id: notifications.id });
  return rows.length > 0;
}

export async function markAllUserNotificationsRead(userId: string): Promise<number> {
  const rows = await db
    .update(notifications)
    .set({ readAt: sql`now()` })
    .where(and(eq(notifications.scope, "user"), eq(notifications.userId, userId), isNull(notifications.readAt)))
    .returning({ id: notifications.id });
  return rows.length;
}

/** Crée une notification pour un utilisateur (client) et envoie le Push si autorisé. */
export async function createUserNotification(input: {
  userId: string;
  type: string;
  title: string;
  body?: string;
  href?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<string | null> {
  const prefs = await getNotificationPreferences(input.userId).catch(() => DEFAULT_NOTIFICATION_PREFERENCES);
  const allowed = allowedByPreferences(prefs, input.type);
  let id: string | null = null;
  if (prefs.inApp && allowed) {
    const [row] = await db
      .insert(notifications)
      .values({
        scope: "user",
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body ?? "",
        href: input.href ?? null,
        metadata: input.metadata ?? {},
      })
      .returning({ id: notifications.id });
    id = row?.id ?? null;
  }
  if (prefs.push && allowed) {
    await sendPushToUser(input.userId, {
      title: input.title,
      body: input.body ?? "",
      href: input.href ?? "/notifications",
      tag: input.type,
      category: notificationCategory(input.type) ?? undefined,
    }).catch(() => 0);
  }
  return id;
}

/** Crée une notification admin (visible par tous les admins) + lignes de lecture. */
export async function createAdminNotification(input: {
  type: string;
  title: string;
  body?: string;
  href?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<string> {
  const [row] = await db
    .insert(notifications)
    .values({
      scope: "admin",
      userId: null,
      type: input.type,
      title: input.title,
      body: input.body ?? "",
      href: input.href ?? null,
      metadata: input.metadata ?? {},
    })
    .returning({ id: notifications.id });
  // Optionnel: on ne pré-crée pas les reads; "non lu" = pas de ligne dans admin_notification_reads
  await sendPushToAdmins({
    title: input.title,
    body: input.body ?? "",
    href: input.href ?? "/admin",
    tag: input.type,
    category: notificationCategory(input.type) ?? undefined,
  }).catch(() => 0);
  return row.id;
}

export type AdminNotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
  readAt: Date | null;
};

export async function listAdminNotifications(adminId: string, limit = 60): Promise<AdminNotificationRow[]> {
  const rows = await db
    .select({
      id: notifications.id,
      type: notifications.type,
      title: notifications.title,
      body: notifications.body,
      href: notifications.href,
      metadata: notifications.metadata,
      createdAt: notifications.createdAt,
      readAt: adminNotificationReads.readAt,
    })
    .from(notifications)
    .leftJoin(
      adminNotificationReads,
      and(eq(adminNotificationReads.notificationId, notifications.id), eq(adminNotificationReads.adminId, adminId)),
    )
    .where(eq(notifications.scope, "admin"))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
  return rows as AdminNotificationRow[];
}

export async function countUnreadAdminNotifications(adminId: string): Promise<number> {
  const rows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .leftJoin(
      adminNotificationReads,
      and(eq(adminNotificationReads.notificationId, notifications.id), eq(adminNotificationReads.adminId, adminId)),
    )
    .where(and(eq(notifications.scope, "admin"), isNull(adminNotificationReads.readAt)));
  return rows.length;
}

export async function markAdminNotificationRead(adminId: string, notificationId: string): Promise<void> {
  if (!isUuid(notificationId)) return;
  await db
    .insert(adminNotificationReads)
    .values({ notificationId, adminId, readAt: sql`now()` })
    .onConflictDoNothing();
}

export async function markAllAdminNotificationsRead(adminId: string): Promise<void> {
  // Insère des reads pour toutes les notifs admin non lues
  await db.execute(sql`
    insert into fp.admin_notification_reads (notification_id, admin_id, read_at)
    select n.id, ${adminId}, now()
    from fp.notifications n
    left join fp.admin_notification_reads r on r.notification_id = n.id and r.admin_id = ${adminId}
    where n.scope = 'admin' and r.notification_id is null
  `);
}
