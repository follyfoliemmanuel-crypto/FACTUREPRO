import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { adminNotificationReads, notifications, user } from "@/db/schema";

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

/** Crée une notification pour un utilisateur (client). */
export async function createUserNotification(input: {
  userId: string;
  type: string;
  title: string;
  body?: string;
  href?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<string> {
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
  return row.id;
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
