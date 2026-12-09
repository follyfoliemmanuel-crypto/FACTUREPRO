import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/app-shell";
import { NotificationList } from "@/components/notifications/notification-center";
import { getMyNotificationsAction, markAllNotificationsReadAction, markNotificationReadAction } from "./actions";
import { countUnreadUserNotifications, listUserNotifications } from "@/lib/data/notifications";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const { user } = await requireUser("/notifications");
  const [items, unread] = await Promise.all([
    listUserNotifications(user.id, 100),
    countUnreadUserNotifications(user.id),
  ]);
  const initialItems = items.map((n) => ({
    ...n,
    createdAt: n.createdAt instanceof Date ? n.createdAt.toISOString() : String(n.createdAt),
    readAt: n.readAt instanceof Date ? n.readAt.toISOString() : n.readAt ? String(n.readAt) : null,
  }));

  return (
    <div className="container max-w-3xl space-y-5 py-6 lg:py-10">
      <PageHeader
        title="Notifications"
        description="Suivez vos paiements, vos codes d'activation et les événements de votre compte. Cliquez sur une notification pour lire le message complet."
      />
      <NotificationList
        initialItems={initialItems}
        initialUnread={unread}
        actions={{
          load: getMyNotificationsAction,
          markRead: markNotificationReadAction,
          markAllRead: markAllNotificationsReadAction,
        }}
      />
    </div>
  );
}
