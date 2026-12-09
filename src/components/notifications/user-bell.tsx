"use client";
import { getMyNotificationsAction, markAllNotificationsReadAction, markNotificationReadAction } from "@/app/(compte)/notifications/actions";
import { NotificationBell } from "./notification-center";

const actions = {
  load: getMyNotificationsAction,
  markRead: markNotificationReadAction,
  markAllRead: markAllNotificationsReadAction,
};

export function UserNotificationsBell({ triggerClassName }: { triggerClassName?: string }) {
  return (
    <NotificationBell
      actions={actions}
      viewAllHref="/notifications"
      placement="up"
      triggerClassName={triggerClassName}
    />
  );
}
