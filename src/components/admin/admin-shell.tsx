"use client";
import { SessionKeepAlive } from "@/components/auth/session-keepalive";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  Cpu,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { signOut } from "@/app/(auth)/actions";
import { cn } from "@/lib/utils";
import { AdminNotificationsBell } from "./admin-notifications-bell";

const NAV = [
  { href: "/admin", label: "Tableau de bord", short: "Accueil", icon: LayoutDashboard, exact: true },
  { href: "/admin/assistant", label: "Assistant IA", short: "Assistant", icon: Sparkles },
  { href: "/admin/ia", label: "Réglages IA", short: "IA", icon: Cpu },
  { href: "/admin/paiements", label: "Paiements", short: "Paiements", icon: Receipt },
  { href: "/admin/utilisateurs", label: "Utilisateurs", short: "Comptes", icon: Users },
  { href: "/admin/codes", label: "Gestion des activations", short: "Activations", icon: KeyRound },
  { href: "/admin/journal", label: "Journal", short: "Journal", icon: ScrollText },
  { href: "/admin/parametres", label: "Paramètres", short: "Paramètres", icon: Settings },
];

const active = (path: string, href: string, exact?: boolean) =>
  exact ? path === href : path === href || path.startsWith(`${href}/`);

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
  return (
    <div className="min-h-dvh bg-[hsl(200_20%_97%)] lg:grid lg:grid-cols-[240px_1fr]">
      <SessionKeepAlive />
      <aside className="sticky top-0 hidden h-dvh flex-col bg-ink px-3 py-5 text-white lg:flex">
        <div className="px-2">
          <BrandMark className="[&_span]:text-white" />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider">
              <ShieldCheck className="size-3.5" /> Admin
            </span>
            <AdminNotificationsBell />
          </div>
        </div>
        <nav className="mt-6 flex flex-col gap-1" aria-label="Navigation administration">
          {NAV.map((item) => {
            const on = active(pathname, item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                  on ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white",
                )}
              >
                <item.icon className="size-[18px]" />
                <span className="flex-1">{item.label}</span>
                {item.href === "/admin/paiements" && pendingPayments > 0 && (
                  <span className="rounded-full bg-accent px-2 text-xs font-bold text-accent-foreground" aria-label={`${pendingPayments} en attente`}>
                    {pendingPayments}
                  </span>
                )}
                {item.href === "/admin/connexions" && openAlerts > 0 && (
                  <span className="rounded-full bg-destructive px-2 text-xs font-bold text-white" aria-label={`${openAlerts} alerte(s)`}>
                    {openAlerts}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto space-y-1 border-t border-white/10 pt-3">
          <Link href="/tableau-de-bord" className="flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-white/70 hover:bg-white/10 hover:text-white">
            <ArrowLeft className="size-4" /> Espace client
          </Link>
          <p className="truncate px-3 text-xs text-white/50" title={email}>
            {email}
          </p>
          <form action={signOut}>
            <button type="submit" className="flex h-9 w-full items-center gap-2 rounded-lg px-3 text-sm text-white/70 hover:bg-white/10 hover:text-white">
              <LogOut className="size-4" /> Se déconnecter
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-ink px-4 text-white lg:hidden">
          <span className="flex items-center gap-2 font-display font-extrabold">
            <ShieldCheck className="size-5" /> Admin
          </span>
          <div className="flex items-center gap-1">
            <AdminNotificationsBell />
            <form action={signOut}>
              <button type="submit" className="rounded-lg p-2 hover:bg-white/10" aria-label="Se déconnecter">
                <LogOut className="size-5" />
              </button>
            </form>
          </div>
        </header>
        {/* Onglets défilants sur mobile */}
        <nav className="sticky top-14 z-20 flex gap-1 overflow-x-auto border-b bg-card px-2 py-1.5 lg:hidden" aria-label="Sections">
          {NAV.map((item) => {
            const on = active(pathname, item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold",
                  on ? "bg-ink text-white" : "text-muted-foreground",
                )}
              >
                <item.icon className="size-4" /> {item.short}
                {item.href === "/admin/paiements" && pendingPayments > 0 && (
                  <span className="rounded-full bg-accent px-1.5 text-[11px] text-accent-foreground">{pendingPayments}</span>
                )}
                {item.href === "/admin/connexions" && openAlerts > 0 && (
                  <span className="rounded-full bg-destructive px-1.5 text-[11px] text-white">{openAlerts}</span>
                )}
              </Link>
            );
          })}
        </nav>
        <main className="flex-1 p-4 pb-12 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
