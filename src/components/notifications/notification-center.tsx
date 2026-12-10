"use client";
import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Banknote, Bell, CheckCheck, ChevronRight, Crown, Inbox, KeyRound, Loader2, ShieldCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { computeBellPanelPosition } from "@/components/notifications/bell-position";

export type BellItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

export type BellActions = {
  load: () => Promise<{ items: BellItem[]; unread: number }>;
  markRead: (id: string) => Promise<unknown>;
  markAllRead: () => Promise<unknown>;
};

const TYPE_LABEL: Record<string, string> = {
  payment_declared: "Paiement déclaré",
  payment_approved: "Paiement validé",
  payment_rejected: "Paiement refusé",
  activation_code: "Code d'activation",
  code_redeemed: "Activation réussie",
  codes_created: "Codes générés",
  code_sent: "Code envoyé",
  code_revoked: "Code révoqué",
  subscription_expiring: "Abonnement",
  security_alert: "Sécurité",
};

/** Icône + teinte par catégorie, pour un scan rapide de la liste. */
function CategoryIcon({ type, unread = false }: { type: string; unread?: boolean }) {
  let icon = Bell;
  let tone = "bg-primary/10 text-primary";
  if (type.startsWith("payment")) {
    icon = Banknote;
    tone = "bg-sky-500/15 text-sky-600";
  } else if (type.startsWith("activation") || type.startsWith("code")) {
    icon = KeyRound;
    tone = "bg-violet-500/15 text-violet-600";
  } else if (type.startsWith("subscription")) {
    icon = Crown;
    tone = "bg-amber-500/15 text-amber-600";
  } else if (type.startsWith("security") || type.startsWith("login") || type.startsWith("mfa")) {
    icon = ShieldCheck;
    tone = "bg-destructive/10 text-destructive";
  }
  const Icon = icon;
  return (
    <span className={cn("relative flex size-8 shrink-0 items-center justify-center rounded-lg", tone)} aria-hidden>
      <Icon className="size-4" />
      {unread && <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-primary ring-2 ring-card" />}
    </span>
  );
}

function BodyPortal({ children }: { children: React.ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

function typeLabel(type: string): string {
  if (TYPE_LABEL[type]) return TYPE_LABEL[type];
  if (type.startsWith("payment")) return "Paiement";
  if (type.startsWith("activation") || type.startsWith("code")) return "Activation";
  if (type.startsWith("subscription")) return "Abonnement";
  if (type.startsWith("security") || type.startsWith("login") || type.startsWith("mfa")) return "Sécurité";
  return "Notification";
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = Date.now();
  const diff = Math.max(0, now - d.getTime());
  if (diff < 60_000) return "à l'instant";
  if (diff < 3_600_000) return `il y a ${Math.floor(diff / 60_000)} min`;
  if (diff < 86_400_000) return `il y a ${Math.floor(diff / 3_600_000)} h`;
  return d.toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function formatFull(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
}

export function NotificationBell({
  actions,
  viewAllHref,
  placement = "down",
  label = "Notifications",
  triggerClassName,
}: {
  actions: BellActions;
  viewAllHref: string;
  placement?: "down" | "up";
  label?: string;
  /** Ajuste le bouton cloche sur un fond sombre (barre latérale). */
  triggerClassName?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<BellItem[]>([]);
  const [unread, setUnread] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [onlyUnread, setOnlyUnread] = React.useState(false);
  const [detail, setDetail] = React.useState<BellItem | null>(null);
  const [coords, setCoords] = React.useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const panelRef = React.useRef<HTMLDivElement | null>(null);

  const refresh = React.useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setLoading(true);
      try {
        const res = await actions.load();
        setItems(res.items);
        setUnread(res.unread);
      } catch {
        /* le centre de notifications reste utilisable hors ligne */
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [actions],
  );

  React.useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    const onFocus = () => void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  React.useEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    const update = () => {
      const trigger = rootRef.current;
      if (!trigger) return;
      const vv = window.visualViewport;
      setCoords(
        computeBellPanelPosition(trigger.getBoundingClientRect(), {
          width: vv?.width ?? window.innerWidth,
          height: vv?.height ?? window.innerHeight,
        }, { placement }),
      );
    };

    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };

    update();
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
    };
  }, [open, placement]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  React.useEffect(() => {
    const openForGuide = () => setOpen(true);
    const closeForGuide = () => setOpen(false);
    window.addEventListener("fp:open-guide-notifications", openForGuide);
    window.addEventListener("fp:close-guide-notifications", closeForGuide);
    return () => {
      window.removeEventListener("fp:open-guide-notifications", openForGuide);
      window.removeEventListener("fp:close-guide-notifications", closeForGuide);
    };
  }, []);

  React.useEffect(() => {
    if (!detail) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetail(null);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [detail]);

  async function openDetail(item: BellItem) {
    setDetail(item);
    setOpen(false);
    if (!item.readAt) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)));
      setUnread((n) => Math.max(0, n - 1));
      try {
        await actions.markRead(item.id);
      } catch {
        /* l'état sera resynchronisé au prochain rafraîchissement */
      }
    }
  }

  async function markAll() {
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    setUnread(0);
    try {
      await actions.markAllRead();
    } catch {
      void refresh();
    }
  }

  const visible = onlyUnread ? items.filter((n) => !n.readAt) : items;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) void refresh(true);
        }}
        className={cn(
          "relative inline-flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
          triggerClassName,
        )}
        aria-label={`${label}${unread > 0 ? `, ${unread} non lue${unread > 1 ? "s" : ""}` : ""}`}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-4 text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && coords && (
        <BodyPortal>
        <div
          ref={panelRef}
          data-guide="notifications-panel"
          role="dialog"
          aria-label={label}
          style={{ top: coords.top, left: coords.left, width: coords.width, maxHeight: coords.maxHeight }}
          className="fixed z-[80] flex flex-col overflow-hidden rounded-xl border bg-card text-foreground shadow-xl"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2.5">
            <p className="font-display text-sm font-bold">{label}</p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void markAll()}
                disabled={unread === 0}
                className="rounded-md px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-40"
              >
                Tout lire
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary"
                aria-label="Fermer"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
          <div className="flex shrink-0 gap-1 border-b px-3 py-2 text-xs">
            {[
              { key: false, text: "Toutes" },
              { key: true, text: `Non lues${unread ? ` (${unread})` : ""}` },
            ].map((tab) => (
              <button
                key={String(tab.key)}
                type="button"
                onClick={() => setOnlyUnread(tab.key)}
                className={cn(
                  "rounded-full px-2.5 py-1 font-semibold",
                  onlyUnread === tab.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary",
                )}
              >
                {tab.text}
              </button>
            ))}
            <span className="ml-auto inline-flex items-center gap-1 text-muted-foreground">
              {loading ? <Loader2 className="size-3 animate-spin" /> : null}
              {items.length} au total
            </span>
          </div>

          <ul className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain">
            {visible.length === 0 ? (
              <li className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
                <Inbox className="size-6" />
                {onlyUnread ? "Aucune notification non lue." : "Aucune notification pour le moment."}
              </li>
            ) : (
              visible.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void openDetail(item)}
                    className={cn(
                      "flex w-full items-start gap-2.5 px-3 py-3 text-left transition-colors hover:bg-secondary/60",
                      !item.readAt && "bg-primary/[0.04]",
                    )}
                  >
                    <CategoryIcon type={item.type} unread={!item.readAt} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                          {typeLabel(item.type)}
                        </span>
                        <span className="min-w-0 text-right text-[11px] text-muted-foreground" title={formatWhen(item.createdAt)}>
                          {formatFull(item.createdAt)}
                        </span>
                      </span>
                      <span className={cn("mt-0.5 block break-words text-sm", !item.readAt && "font-semibold")}>{item.title}</span>
                      {item.body && (
                        <span className="mt-0.5 block whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">
                          {item.body}
                        </span>
                      )}
                      <span className="sr-only">{item.readAt ? "Notification lue" : "Notification non lue"}</span>
                    </span>
                    <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))
            )}
          </ul>

          <div className="shrink-0 border-t p-2">
            <Link
              href={viewAllHref}
              onClick={() => setOpen(false)}
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "w-full justify-center")}
            >
              Ouvrir le centre de notifications
            </Link>
          </div>
        </div>
        </BodyPortal>
      )}

      {detail && (
        <BodyPortal>
        <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Détail de la notification">
          <div className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border bg-card shadow-xl sm:rounded-2xl">
            <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">{typeLabel(detail.type)}</p>
                <h2 className="mt-0.5 font-display text-lg font-bold leading-snug">{detail.title}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{formatFull(detail.createdAt)}</p>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="rounded-md p-1.5 hover:bg-secondary" aria-label="Fermer">
                <X className="size-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                {detail.body || "Aucun détail supplémentaire pour cette notification."}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t px-4 py-3">
              <Button type="button" variant="outline" size="sm" onClick={() => setDetail(null)}>
                Fermer
              </Button>
              {detail.href && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setDetail(null);
                    router.push(detail.href!);
                  }}
                >
                  Ouvrir la rubrique <ChevronRight />
                </Button>
              )}
            </div>
          </div>
        </div>
        </BodyPortal>
      )}
    </div>
  );
}

/** Liste complète utilisée par les pages « Centre de notifications ». */
export function NotificationList({
  initialItems,
  initialUnread,
  actions,
}: {
  initialItems: BellItem[];
  initialUnread: number;
  actions: BellActions;
}) {
  const router = useRouter();
  const [items, setItems] = React.useState(initialItems);
  const [unread, setUnread] = React.useState(initialUnread);
  const [filter, setFilter] = React.useState<"all" | "unread">("all");
  const [detail, setDetail] = React.useState<BellItem | null>(null);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      void actions
        .load()
        .then((res) => {
          setItems(res.items);
          setUnread(res.unread);
        })
        .catch(() => {});
    }, 45_000);
    const onFocus = () => {
      void actions
        .load()
        .then((res) => {
          setItems(res.items);
          setUnread(res.unread);
        })
        .catch(() => {});
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [actions]);

  const visible = filter === "unread" ? items.filter((n) => !n.readAt) : items;

  React.useEffect(() => {
    if (!detail) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetail(null);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [detail]);

  async function openDetail(item: BellItem) {
    setDetail(item);
    if (!item.readAt) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)));
      setUnread((n) => Math.max(0, n - 1));
      try {
        await actions.markRead(item.id);
      } catch {
        /* resynchronisé au prochain chargement */
      }
    }
  }

  async function markAll() {
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    setUnread(0);
    try {
      await actions.markAllRead();
    } catch {
      /* silencieux : l'utilisateur peut réessayer */
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-full border p-1">
          {(
            [
              { key: "all", text: `Toutes (${items.length})` },
              { key: "unread", text: `Non lues (${unread})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold",
                filter === tab.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary",
              )}
            >
              {tab.text}
            </button>
          ))}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void markAll()} disabled={unread === 0}>
          <CheckCheck /> Tout marquer comme lu
        </Button>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
          <Inbox className="mx-auto mb-2 size-6" />
          {filter === "unread" ? "Aucune notification non lue." : "Aucune notification pour le moment."}
        </div>
      ) : (
        <ul className="space-y-2">
          {visible.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => void openDetail(item)}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border bg-card p-3 text-left shadow-card transition-colors hover:border-primary/30",
                  !item.readAt && "border-primary/30 bg-primary/[0.03]",
                )}
              >
                <CategoryIcon type={item.type} unread={!item.readAt} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-primary">{typeLabel(item.type)}</span>
                    <span className="text-[11px] text-muted-foreground">{formatFull(item.createdAt)}</span>
                  </span>
                  <span className={cn("mt-0.5 block break-words text-sm", !item.readAt && "font-semibold")}>{item.title}</span>
                  {item.body && (
                    <span className="mt-1 block whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
                      {item.body}
                    </span>
                  )}
                  <span className="sr-only">{item.readAt ? "Notification lue" : "Notification non lue"}</span>
                </span>
                <ChevronRight className="mt-2 size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {detail && (
        <BodyPortal>
        <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Détail de la notification">
          <div className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border bg-card shadow-xl sm:rounded-2xl">
            <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">{typeLabel(detail.type)}</p>
                <h2 className="mt-0.5 font-display text-lg font-bold leading-snug">{detail.title}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{formatFull(detail.createdAt)}</p>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="rounded-md p-1.5 hover:bg-secondary" aria-label="Fermer">
                <X className="size-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{detail.body || "Aucun détail supplémentaire."}</p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t px-4 py-3">
              <Button type="button" variant="outline" size="sm" onClick={() => setDetail(null)}>
                Fermer
              </Button>
              {detail.href && (
                <Button type="button" size="sm" onClick={() => { setDetail(null); router.push(detail.href!); }}>
                  Ouvrir la rubrique <ChevronRight />
                </Button>
              )}
            </div>
          </div>
        </div>
        </BodyPortal>
      )}
    </div>
  );
}
