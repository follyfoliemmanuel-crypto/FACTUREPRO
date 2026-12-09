"use server";
import { requireUser } from "@/lib/auth/session";
import {
  countUnreadUserNotifications,
  listUserNotifications,
  markAllUserNotificationsRead,
  markUserNotificationRead,
} from "@/lib/data/notifications";

export async function getMyNotificationsAction() {
  const { user } = await requireUser("/notifications");
  const [items, unread] = await Promise.all([
    listUserNotifications(user.id, 30),
    countUnreadUserNotifications(user.id),
  ]);
  return {
    items: items.map((n) => ({
      ...n,
      createdAt: n.createdAt instanceof Date ? n.createdAt.toISOString() : String(n.createdAt),
      readAt: n.readAt instanceof Date ? n.readAt.toISOString() : n.readAt ? String(n.readAt) : null,
    })),
    unread,
  };
}

export async function markNotificationReadAction(id: string) {
  const { user } = await requireUser("/notifications");
  await markUserNotificationRead(user.id, id);
  return { ok: true };
}

export async function markAllNotificationsReadAction() {
  const { user } = await requireUser("/notifications");
  const n = await markAllUserNotificationsRead(user.id);
  return { ok: true, count: n };
}
