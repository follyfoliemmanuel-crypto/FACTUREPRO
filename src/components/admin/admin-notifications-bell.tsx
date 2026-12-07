"use client";
import * as React from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { getAdminNotificationsAction, markAdminNotificationReadAction, markAllAdminNotificationsReadAction } from "@/app/admin/(secure)/actions";

type Item = { id: string; title: string; body: string; href: string | null; readAt: string | null; createdAt: string };

export function AdminNotificationsBell() {
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<Item[]>([]);
  const [unread, setUnread] = React.useState(0);

  async function refresh() {
    try {
      const res = await getAdminNotificationsAction();
      setItems(res.items as Item[]);
      setUnread(res.unread);
    } catch {
      /* ignore */
    }
  }

  React.useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), 60000);
    return () => clearInterval(t);
  }, []);

  async function readOne(id: string, href: string | null) {
    await markAdminNotificationReadAction(id);
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, readAt: new Date().toISOString() } : x)));
    setUnread((u) => Math.max(0, u - 1));
  }

  async function readAll() {
    await markAllAdminNotificationsReadAction();
    setItems((prev) => prev.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })));
    setUnread(0);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => { setOpen((v) => !v); if (!open) void refresh(); }}
        className="relative flex size-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
        aria-label="Notifications admin"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-[120] w-[min(90vw,380px)] rounded-xl border bg-card p-3 text-foreground shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="text-xs text-primary hover:underline">
                Tout marquer lu
              </button>
            )}
          </div>
          {items.length === 0 && <p className="py-4 text-center text-xs text-muted-foreground">Aucune notification.</p>}
          <ul className="max-h-80 space-y-2 overflow-auto">
            {items.map((n) => (
              <li key={n.id} className={`rounded-lg border p-2 ${n.readAt ? "opacity-70" : "bg-primary/5"}`}>
                <p className="text-sm font-medium">{n.title}</p>
                {n.body && <p className="mt-0.5 text-xs text-muted-foreground">{n.body}</p>}
                <div className="mt-1 flex gap-2">
                  {n.href && (
                    <Link href={n.href} onClick={() => void readOne(n.id, n.href)} className="text-xs text-primary hover:underline">
                      Ouvrir
                    </Link>
                  )}
                  {!n.readAt && (
                    <button type="button" onClick={() => void readOne(n.id, n.href)} className="text-xs text-muted-foreground hover:underline">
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
