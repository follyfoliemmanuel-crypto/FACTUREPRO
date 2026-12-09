"use client";
import { SessionKeepAlive } from "@/components/auth/session-keepalive";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Cpu,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { signOut } from "@/app/(auth)/actions";
import { cn } from "@/lib/utils";
import { AdminNotificationsBell } from "./admin-notifications-bell";

const NAV = [
  { href: "/admin", label: "Tableau de bord", short: "Accueil", icon: LayoutDashboard, exact: true },
  { href: "/admin/notifications", label: "Notifications", short: "Notifications", icon: Bell },
  { href: "/admin/assistant", label: "Assistant IA", short: "Assistant", icon: Sparkles },
  { href: "/admin/ia", label: "Réglages IA", short: "IA", icon: Cpu },
  { href: "/admin/paiements", label: "Paiements", short: "Paiements", icon: Receipt },
  { href: "/admin/utilisateurs", label: "Utilisateurs", short: "Comptes", icon: Users },
  { href: "/admin/codes", label: "Gestion des activations", short: "Activations", icon: KeyRound },
  { href: "/admin/journal", label: "Journal", short: "Journal", icon: ScrollText },
  { href: "/admin/parametres", label: "Paramètres", short: "Paramètres", icon: Settings },
];

const STORAGE_KEY = "fp.adminSidebar.collapsed";

const active = (path: string, href: string, exact?: boolean) =>
  exact ? path === href : path === href || path.startsWith(`${href}/`);

function Badge({ value, tone = "accent" }: { value: number; tone?: "accent" | "danger" }) {
  if (value <= 0) return null;
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 text-xs font-bold",
        tone === "accent" ? "bg-accent text-accent-foreground" : "bg-destructive text-white",
      )}
    >
      {value}
    </span>
  );
}

function navBadge(href: string, pendingPayments: number, openAlerts: number) {
  if (href === "/admin/paiements") return <Badge value={pendingPayments} />;
  if (href === "/admin/connexions") return <Badge value={openAlerts} tone="danger" />;
  return null;
}

export function AdminShell({
  email,
  pendingPayments,
  openAlerts = 0,
  children,
}: {
  email: string;
  pendingPayments: number;
  openAlerts?: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);

  React.useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      /* menu déployé */
    }
  }, []);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  function toggleCollapsed() {
    setCollapsed((value) => {
      const next = !value;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        /* préférence non persistée */
      }
      return next;
    });
  }

  const navItems = NAV.map((item) => {
    const on = active(pathname, item.href, item.exact);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={on ? "page" : undefined}
        aria-label={item.label}
        title={collapsed ? item.label : undefined}
        className={cn(
          "flex h-10 items-center gap-3 rounded-lg text-sm font-medium transition-colors",
          "px-3",
          collapsed && "lg:justify-center lg:px-0",
          on ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white",
        )}
      >
        <item.icon className="size-[18px] shrink-0" />
        <span className={cn("flex-1 truncate", collapsed && "lg:hidden")}>{item.label}</span>
        <span className={cn(collapsed && "lg:hidden")}>{navBadge(item.href, pendingPayments, openAlerts)}</span>
      </Link>
    );
  });

  return (
    <div className={cn("min-h-dvh bg-[hsl(200_20%_97%)] lg:grid", collapsed ? "lg:grid-cols-[76px_1fr]" : "lg:grid-cols-[240px_1fr]")}>
      <SessionKeepAlive />
      {mobileOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden />
      )}
      <aside
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen ? true : undefined}
        aria-label="Navigation administration"
        className={cn(
          "flex-col bg-ink text-white z-[55]",
          mobileOpen
            ? "fixed inset-y-0 left-0 z-[60] flex w-[280px] max-w-[86vw] overflow-y-auto px-3 py-4 shadow-2xl"
            : "sticky top-0 hidden h-dvh lg:flex",
          !mobileOpen && (collapsed ? "lg:px-2 lg:py-4" : "lg:px-3 lg:py-5"),
        )}
      >
        <div className={cn("flex items-center justify-between gap-2 px-1", collapsed && "lg:flex-col")}>
          <Link href="/admin" aria-label="Administration" className="min-w-0" title="Administration">
            {collapsed ? (
              <>
                <span className="hidden size-10 items-center justify-center rounded-lg bg-white/10 lg:flex">
                  <ShieldCheck className="size-5" />
                </span>
                <span className="lg:hidden">
                  <BrandMark />
                </span>
              </>
            ) : (
              <BrandMark className="[&_img]:h-10 [&_img]:max-w-[190px]" />
            )}
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-2 text-white/70 hover:bg-white/10 lg:hidden"
            aria-label="Fermer le menu"
          >
            <X className="size-5" />
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="hidden size-9 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white lg:flex"
            aria-label={collapsed ? "Déployer le menu" : "Réduire le menu"}
            title={collapsed ? "Déployer le menu" : "Réduire le menu"}
          >
            {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
          </button>
        </div>
        <div className={cn("mt-2 flex items-center justify-between gap-2 px-1", collapsed && "lg:justify-center")}>
          <span className={cn("inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider", collapsed && "lg:hidden")}>
            <ShieldCheck className="size-3.5" /> Admin
          </span>
          <div className={cn(collapsed && "lg:mx-auto")}>
            <AdminNotificationsBell />
          </div>
        </div>

        <nav className="mt-5 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pb-3" aria-label="Navigation administration">
          {navItems}
        </nav>

        <div className="mt-auto space-y-1 border-t border-white/10 pt-3">
          <Link
            href="/tableau-de-bord"
            title={collapsed ? "Espace client" : undefined}
            className={cn(
              "flex h-9 items-center gap-2 rounded-lg text-sm text-white/70 hover:bg-white/10 hover:text-white",
              "px-3",
              collapsed && "lg:justify-center lg:px-0",
            )}
          >
            <ArrowLeft className="size-4 shrink-0" />
            <span className={cn(collapsed && "lg:hidden")}>Espace client</span>
          </Link>
          <p className={cn("truncate px-3 text-xs text-white/50", collapsed && "lg:hidden")} title={email}>
            {email}
          </p>
          <form action={signOut}>
            <button
              type="submit"
              title={collapsed ? "Se déconnecter" : undefined}
              aria-label="Se déconnecter"
              className={cn(
                "flex h-9 w-full items-center gap-2 rounded-lg text-sm text-white/70 hover:bg-white/10 hover:text-white",
                "px-3",
                collapsed && "lg:justify-center lg:px-0",
              )}
            >
              <LogOut className="size-4 shrink-0" />
              <span className={cn(collapsed && "lg:hidden")}>Se déconnecter</span>
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-[55] flex h-14 min-w-0 items-center justify-between gap-2 bg-ink px-3 text-white lg:hidden">
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 hover:bg-white/10"
              aria-label="Ouvrir le menu"
              aria-expanded={mobileOpen}
            >
              <Menu className="size-5" />
            </button>
            <span className="flex min-w-0 items-center gap-2 font-display text-sm font-extrabold">
              <ShieldCheck className="size-5 shrink-0" /> <span className="hidden xs:inline">Admin</span>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <AdminNotificationsBell />
            <form action={signOut}>
              <button type="submit" className="rounded-lg p-2 hover:bg-white/10" aria-label="Se déconnecter">
                <LogOut className="size-5" />
              </button>
            </form>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-3 pb-12 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
