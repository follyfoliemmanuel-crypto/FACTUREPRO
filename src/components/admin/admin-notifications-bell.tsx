"use client";
import { getAdminNotificationsAction, markAdminNotificationReadAction, markAllAdminNotificationsReadAction } from "@/app/admin/(secure)/actions";
import { NotificationBell } from "@/components/notifications/notification-center";

const actions = {
  load: getAdminNotificationsAction,
  markRead: markAdminNotificationReadAction,
  markAllRead: markAllAdminNotificationsReadAction,
};

export function AdminNotificationsBell() {
  return <NotificationBell actions={actions} viewAllHref="/admin/notifications" label="Notifications administration" />;
}
