import type { Metadata } from "next";
import { AdminTitle } from "@/components/admin/ui";
import { NotificationList } from "@/components/notifications/notification-center";
import { getAdminNotificationsAction, markAdminNotificationReadAction, markAllAdminNotificationsReadAction } from "@/app/admin/(secure)/actions";
import { countUnreadAdminNotifications, listAdminNotifications } from "@/lib/data/notifications";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function AdminNotificationsPage() {
  const { user } = await requireAdmin();
  const [items, unread] = await Promise.all([
    listAdminNotifications(user.id, 100),
    countUnreadAdminNotifications(user.id),
  ]);
  const initialItems = items.map((n) => ({
    ...n,
    createdAt: n.createdAt instanceof Date ? n.createdAt.toISOString() : String(n.createdAt),
    readAt: n.readAt instanceof Date ? n.readAt.toISOString() : n.readAt ? String(n.readAt) : null,
  }));

  return (
    <>
      <AdminTitle
        title="Centre de notifications"
        description="Demandes d'activation, paiements, codes et événements de sécurité. Chaque notification s'ouvre sur son message complet."
      />
      <NotificationList
        initialItems={initialItems}
        initialUnread={unread}
        actions={{
          load: getAdminNotificationsAction,
          markRead: markAdminNotificationReadAction,
          markAllRead: markAllAdminNotificationsReadAction,
        }}
      />
    </>
  );
}
