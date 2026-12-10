"use client";
import { SessionKeepAlive } from "@/components/auth/session-keepalive";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CreditCard,
  FileText,
  HelpCircle,
  Home,
  KeyRound,
  LayoutDashboard,
  LayoutTemplate,
  Menu,
  Palette,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { cn } from "@/lib/utils";
import { BrandMark } from "./brand-mark";
import { buttonVariants } from "@/components/ui/button";
import { UserNotificationsBell } from "@/components/notifications/user-bell";

const NAV = [
  { href: "/tableau-de-bord", label: "Tableau de bord", short: "Accueil", icon: LayoutDashboard, mobileIcon: Home },
  { href: "/assistant", label: "Assistant IA", short: "Assistant", icon: Sparkles, mobileIcon: Sparkles },
  { href: "/documents", label: "Documents", short: "Documents", icon: FileText },
  { href: "/clients", label: "Clients", short: "Clients", icon: Users },
  { href: "/depenses", label: "Dépenses", short: "Dépenses", icon: Wallet },
  { href: "/rapports", label: "Rapports", short: "Rapports", icon: BarChart3 },
  { href: "/entreprise", label: "Mon entreprise", short: "Entreprise", icon: Store, exact: true },
  { href: "/entreprise/design", label: "Design des documents", short: "Design", icon: Palette },
  { href: "/modeles", label: "Modèles de documents", short: "Modèles", icon: LayoutTemplate },
  { href: "/entreprise/personnalisation", label: "Personnaliser mes documents", short: "Perso", icon: FileText },
  { href: "/activation", label: "Activation", short: "Activation", icon: KeyRound },
  { href: "/abonnement", label: "Abonnement", short: "Abonnement", icon: CreditCard },
  { href: "/parametres", label: "Paramètres", short: "Paramètres", icon: Settings },
  { href: "/aide", label: "Aide & assistance", short: "Aide", icon: HelpCircle },
];

const STORAGE_KEY = "fp.sidebar.collapsed";

function isActive(pathname: string, href: string, exact?: boolean) {
  if (href === "/documents") return pathname === "/documents" || (pathname.startsWith("/documents/") && !pathname.startsWith("/documents/nouveau"));
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

const guideTarget = (href: string) =>
  href === "/tableau-de-bord"
    ? "nav-dashboard"
    : href === "/documents"
      ? "nav-documents"
      : href === "/clients"
        ? "nav-clients"
        : href === "/entreprise"
          ? "nav-company"
          : href === "/entreprise/design"
            ? "nav-personalization"
            : href === "/parametres"
              ? "nav-settings"
              : href === "/abonnement"
                ? "nav-subscription"
                : undefined;

export interface ShellAccount {
  email: string;
  name?: string;
  isAdmin: boolean;
}

export function AppShell({
  children,
  account,
  locked = false,
}: {
  children: React.ReactNode;
  account: ShellAccount;
  /** Abonnement inactif : seule la page Abonnement est utilisable. */
  locked?: boolean;
}) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);
  const mobileNav = [NAV[0], NAV[2], null, NAV[3], NAV[1]];
  const initial = (account.name || account.email).trim().charAt(0).toUpperCase() || "U";

  React.useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      /* stockage indisponible : menu déployé */
    }
  }, []);

  React.useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!mobileMenuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [mobileMenuOpen]);

  React.useEffect(() => {
    const openForGuide = () => {
      if (window.innerWidth < 1024) setMobileMenuOpen(true);
    };
    const closeForGuide = () => setMobileMenuOpen(false);
    window.addEventListener("fp:open-guide-menu", openForGuide);
    window.addEventListener("fp:close-guide-menu", closeForGuide);
    return () => {
      window.removeEventListener("fp:open-guide-menu", openForGuide);
      window.removeEventListener("fp:close-guide-menu", closeForGuide);
    };
  }, []);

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

  return (
    <div className={cn("min-h-dvh lg:grid", collapsed ? "lg:grid-cols-[76px_1fr]" : "lg:grid-cols-[248px_1fr]")}>
      <SessionKeepAlive />
      {/* Barre latérale (ordinateur / tablette paysage) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 lg:hidden" onClick={() => setMobileMenuOpen(false)} aria-hidden />
      )}
      <aside
        role={mobileMenuOpen ? "dialog" : undefined}
        aria-modal={mobileMenuOpen ? true : undefined}
        aria-label="Navigation principale"
        className={cn(
          "h-dvh flex-col border-r border-white/10 bg-ink text-white z-[55]",
          mobileMenuOpen
            ? "fixed inset-y-0 left-0 z-[60] flex w-[272px] max-w-[85vw] overflow-y-auto px-3 py-4 shadow-xl lg:hidden"
            : "sticky top-0 hidden lg:flex",
          !mobileMenuOpen && (collapsed ? "lg:px-2 lg:py-4" : "lg:px-3 lg:py-4"),
        )}
      >
        <div className={cn("flex items-center justify-between gap-1 px-1", collapsed && "lg:flex-col lg:gap-2")}>
          {collapsed ? (
            <>
              <Link
            prefetch={false}
                href="/tableau-de-bord"
                className="hidden size-10 items-center justify-center rounded-lg bg-primary text-sm font-extrabold text-primary-foreground lg:flex"
                aria-label="Tableau de bord"
                title="Tableau de bord"
              >
                FP
              </Link>
              <Link prefetch={false} href="/tableau-de-bord" className="px-1 lg:hidden" aria-label="Tableau de bord">
                <span className="inline-flex items-center rounded-xl bg-white px-2 py-1.5">
                  <BrandMark className="[&_img]:h-8 [&_img]:max-w-[140px]" />
                </span>
              </Link>
            </>
          ) : (
            <Link prefetch={false} href="/tableau-de-bord" className="px-1" aria-label="Tableau de bord">
              <span className="inline-flex items-center rounded-xl bg-white px-2 py-1.5">
                <BrandMark className="[&_img]:h-8 [&_img]:max-w-[140px]" />
              </span>
            </Link>
          )}
          <button
            type="button"
            className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fermer le menu"
          >
            <X className="size-5" />
          </button>
          <button
            type="button"
            data-guide="sidebar-toggle"
            onClick={toggleCollapsed}
            className={cn(
              "hidden size-9 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white lg:flex",
              collapsed ? "lg:mx-auto" : "lg:ml-auto",
            )}
            aria-label={collapsed ? "Déployer le menu" : "Réduire le menu"}
            title={collapsed ? "Déployer le menu" : "Réduire le menu"}
          >
            {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
          </button>
        </div>

        <Link
            prefetch={false}
          href="/documents/nouveau"
          data-guide="create-document-btn"
          title={collapsed ? "Nouveau document" : undefined}
          aria-label="Nouveau document"
          className={cn(
            buttonVariants({ size: "default" }),
            "mx-1 mt-4 w-[calc(100%-0.5rem)] justify-center",
            collapsed && "lg:mx-auto lg:size-10 lg:w-10 lg:px-0",
          )}
        >
          <Plus />
          <span className={cn(collapsed && "lg:hidden")}>Nouveau document</span>
        </Link>

        <nav
          className={cn(
            "mt-4 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pb-3",
            collapsed ? "lg:pr-0 lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden" : "pr-1",
          )}
          aria-label="Navigation principale"
        >
          <Link
            prefetch={false}
            href="/?vitrine=1"
            title={collapsed ? "Accueil du site" : undefined}
            aria-current={pathname === "/" ? "page" : undefined}
            className={cn(
              "flex h-10 shrink-0 items-center gap-3 rounded-lg text-sm font-medium transition-colors",
              "px-3",
              collapsed && "lg:justify-center lg:px-0",
              pathname === "/" ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/10 hover:text-white",
            )}
          >
            <Home className="size-[18px] shrink-0" />
            <span className={cn("truncate", collapsed && "lg:hidden")}>Accueil du site</span>
          </Link>
          {NAV.map((item) => {
            const active = isActive(pathname, item.href, item.exact);
            return (
              <Link
            prefetch={false}
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                data-guide={guideTarget(item.href)}
                className={cn(
                  "flex h-10 shrink-0 items-center gap-3 rounded-lg text-sm font-medium transition-colors",
                  "px-3",
                  collapsed && "lg:justify-center lg:px-0",
                  active ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/10 hover:text-white",
                )}
              >
                <item.icon className="size-[18px] shrink-0" />
                <span className={cn("truncate", collapsed && "lg:hidden")}>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 space-y-2 border-t border-white/10 pt-3">
          <div
            data-guide="notifications-bell"
            className={cn("flex justify-end px-1", collapsed && "lg:justify-center lg:px-0")}
          >
            <UserNotificationsBell triggerClassName="text-white/70 hover:bg-white/10 hover:text-white" />
          </div>
          {account.isAdmin && (
            <Link
            prefetch={false}
              href="/admin"
              title={collapsed ? "Administration" : undefined}
              aria-label="Administration"
              className={cn(
                "flex h-10 items-center gap-3 rounded-lg text-sm font-semibold text-emerald-300 hover:bg-white/10 hover:text-white",
                "px-3",
                collapsed && "lg:justify-center lg:px-0",
              )}
            >
              <ShieldCheck className="size-[18px] shrink-0" />
              <span className={cn(collapsed && "lg:hidden")}>Administration</span>
            </Link>
          )}
          <div className={cn("rounded-xl border border-white/10 bg-white/5 p-3", collapsed && "lg:p-1.5")}>
            <Link
            prefetch={false}
              href="/parametres"
              className={cn("flex items-center gap-3 rounded-lg hover:text-white", collapsed && "justify-center")}
              title={collapsed ? `${account.name || account.email} · Paramètres` : undefined}
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-400/20 text-sm font-bold text-emerald-300">
                {initial}
              </span>
              <span className={cn("min-w-0", collapsed && "lg:hidden")}>
                <span className="block truncate text-sm font-semibold" title={account.name || account.email}>
                  {account.name || account.email}
                </span>
                <span className="block truncate text-xs text-white/55" title={account.email}>
                  {account.email}
                </span>
              </span>
            </Link>
            <Link
            prefetch={false}
              href="/parametres"
              className={cn("mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-white/80 hover:text-white", collapsed && "lg:hidden")}
            >
              <Settings className="size-4" /> Mon profil
            </Link>
            {account.isAdmin && (
              <span className={cn("mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300", collapsed && "lg:hidden")}>
                <ShieldCheck className="size-3" /> Administrateur
              </span>
            )}
            <form action={signOut}>
              <button
                type="submit"
                title={collapsed ? "Se déconnecter" : undefined}
                aria-label="Se déconnecter"
                className={cn(
                  "mt-1.5 inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold text-white/75 hover:text-white",
                  collapsed && "lg:mx-auto lg:mt-2 lg:size-10 lg:items-center lg:justify-center lg:hover:bg-white/10",
                )}
              >
                <LogOut className="size-4" /> <span className={cn(collapsed && "lg:hidden")}>Se déconnecter</span>
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* En-tête mobile : volontairement compact pour éviter tout débordement */}
        <header className="sticky top-0 z-[55] flex h-14 min-w-0 items-center justify-between gap-2 border-b border-border/70 bg-background px-3 lg:hidden">
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              data-guide="sidebar-toggle"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-secondary"
              aria-label="Ouvrir le menu"
              aria-expanded={mobileMenuOpen}
            >
              <Menu className="size-5" />
            </button>
            <Link prefetch={false} href="/tableau-de-bord" aria-label="Tableau de bord" className="min-w-0">
              <BrandMark className="[&_img]:h-8 [&_img]:max-w-[132px] [&_img]:sm:h-9 [&_img]:sm:max-w-[160px]" />
            </Link>
          </div>
          <div data-guide="notifications-bell" className="flex shrink-0 items-center gap-0.5">
            <UserNotificationsBell />
          </div>
        </header>
        {locked && (
          <div className="border-b border-warning/40 bg-warning/10 px-4 py-2.5 text-center text-sm">
            Votre abonnement n&apos;est pas actif : activez-le ci-dessous pour accéder à toutes les fonctionnalités.
          </div>
        )}

        <main className="min-w-0 flex-1 pb-24 lg:pb-10">{children}</main>

        {/* Barre de navigation basse (smartphones) */}
        <nav
          aria-label="Navigation mobile"
          className="safe-bottom fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border/70 bg-card/98 px-1 pt-1.5 backdrop-blur lg:hidden"
        >
          {mobileNav.map((item, i) => {
            if (!item) {
              return (
                <div key="create" className="flex justify-center">
                  <Link
            prefetch={false}
                    href="/documents/nouveau"
                    aria-label="Créer un devis ou une facture"
                    data-guide="create-document-btn"
                    className="-mt-6 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lift ring-4 ring-background transition-transform active:scale-95"
                  >
                    <Plus className="size-7" />
                  </Link>
                </div>
              );
            }
            const Icon = item.mobileIcon ?? item.icon;
            const active = isActive(pathname, item.href, item.exact);
            return (
              <Link
            prefetch={false}
                key={`${item.href}-${i}`}
                href={item.href}
                aria-current={active ? "page" : undefined}
                data-guide={guideTarget(item.href)}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11px] font-semibold",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="size-[22px]" strokeWidth={active ? 2.4 : 2} />
                {item.short}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground sm:text-[15px]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
