"use client";
import * as React from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { getMyNotificationsAction, markAllNotificationsReadAction, markNotificationReadAction } from "@/app/(app)/notifications/actions";

type Item = { id: string; title: string; body: string; href: string | null; readAt: string | null; createdAt: string };

export function UserNotificationsBell() {
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<Item[]>([]);
  const [unread, setUnread] = React.useState(0);
  const [loading, setLoading] = React.useState(false);

  async function refresh() {
    setLoading(true);
    try {
      const res = await getMyNotificationsAction();
      setItems(res.items);
      setUnread(res.unread);
    } finally {
      setLoading(false);
    }
  }

  React.useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), 60000);
    return () => clearInterval(t);
  }, []);

  async function onOpen() {
    setOpen((v) => !v);
    if (!open) await refresh();
  }

  async function readOne(id: string) {
    await markNotificationReadAction(id);
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, readAt: new Date().toISOString() } : x)));
    setUnread((u) => Math.max(0, u - 1));
  }

  async function readAll() {
    await markAllNotificationsReadAction();
    setItems((prev) => prev.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })));
    setUnread(0);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onOpen}
        className="relative flex size-9 items-center justify-center rounded-lg border border-border/70 bg-card text-muted-foreground hover:text-foreground"
        aria-label="Notifications"
      >
        <Bell className="size-4" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-[120] w-[min(90vw,360px)] rounded-xl border bg-card p-3 shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="text-xs text-primary hover:underline">
                Tout marquer lu
              </button>
            )}
          </div>
          {loading && <p className="py-4 text-center text-xs text-muted-foreground">Chargement…</p>}
          {!loading && items.length === 0 && <p className="py-4 text-center text-xs text-muted-foreground">Aucune notification.</p>}
          <ul className="max-h-80 space-y-2 overflow-auto">
            {items.map((n) => (
              <li key={n.id} className={`rounded-lg border p-2 ${n.readAt ? "opacity-70" : "bg-primary/5"}`}>
                <p className="text-sm font-medium">{n.title}</p>
                {n.body && <p className="mt-0.5 text-xs text-muted-foreground">{n.body}</p>}
                <div className="mt-1 flex gap-2">
                  {n.href && (
                    <Link href={n.href} onClick={() => void readOne(n.id)} className="text-xs text-primary hover:underline">
                      Ouvrir
                    </Link>
                  )}
                  {!n.readAt && (
                    <button type="button" onClick={() => void readOne(n.id)} className="text-xs text-muted-foreground hover:underline">
                      Marquer lu
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
