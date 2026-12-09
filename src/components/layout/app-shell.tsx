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
  LayoutDashboard,
  LayoutTemplate,
  Menu,
  Palette,
  LogOut,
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
  { href: "/abonnement", label: "Abonnement", short: "Abonnement", icon: CreditCard },
  { href: "/parametres", label: "Paramètres", short: "Paramètres", icon: Settings },
  { href: "/aide", label: "Aide & assistance", short: "Aide", icon: HelpCircle },
];

function isActive(pathname: string, href: string, exact?: boolean) {
  if (href === "/documents") return pathname === "/documents" || (pathname.startsWith("/documents/") && !pathname.startsWith("/documents/nouveau"));
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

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
  const mobileNav = [NAV[0], NAV[2], null, NAV[3], NAV[1]];

  React.useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <SessionKeepAlive />
      {/* Barre latérale (ordinateur / tablette paysage) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 lg:hidden" onClick={() => setMobileMenuOpen(false)} aria-hidden />
      )}
      <aside
        className={cn(
          "h-dvh flex-col border-r border-border/70 bg-card px-3 py-4 backdrop-blur",
          mobileMenuOpen
            ? "fixed inset-y-0 left-0 z-[60] flex w-[272px] max-w-[85vw] shadow-xl"
            : "sticky top-0 hidden lg:flex lg:bg-card/80",
        )}
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <Link href="/tableau-de-bord" className="px-1" aria-label="Tableau de bord">
            <BrandMark />
          </Link>
          <button
            type="button"
            className="rounded-lg p-2 text-muted-foreground hover:bg-secondary lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fermer le menu"
          >
            <X className="size-5" />
          </button>
        </div>
        <Link href="/documents/nouveau" data-guide="create-document-btn" className={cn(buttonVariants({ size: "default" }), "mx-1 mt-4 w-[calc(100%-0.5rem)] justify-center")}>
          <Plus /> Nouveau document
        </Link>
        <nav className="mt-4 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pb-3 pr-1" aria-label="Navigation principale">
          <Link
            href="/?vitrine=1"
            aria-current={pathname === "/" ? "page" : undefined}
            className={cn(
              "flex h-10 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
              pathname === "/" ? "bg-primary/[0.08] text-primary" : "text-foreground/70 hover:bg-secondary/70 hover:text-foreground",
            )}
          >
            <Home className="size-[18px]" />
            Accueil du site
          </Link>
          {NAV.map((item) => {
            const active = isActive(pathname, item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                data-guide={
                  item.href === "/tableau-de-bord"
                    ? "nav-dashboard"
                    : item.href === "/documents"
                      ? "nav-documents"
                      : item.href === "/clients"
                        ? "nav-clients"
                        : item.href === "/abonnement"
                          ? "nav-subscription"
                          : undefined
                }
                className={cn(
                  "flex h-10 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                  active ? "bg-primary/[0.08] text-primary" : "text-foreground/70 hover:bg-secondary/70 hover:text-foreground",
                )}
              >
                <item.icon className="size-[18px]" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="shrink-0 space-y-2 border-t border-border/60 pt-3">
          <div className="flex justify-end px-1">
            <UserNotificationsBell />
          </div>
          {account.isAdmin && (
            <Link
              href="/admin"
              className="flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary/10"
            >
              <ShieldCheck className="size-[18px]" /> Administration
            </Link>
          )}
          <div className="rounded-xl border bg-background/60 p-3">
            <Link href="/parametres" className="flex items-center gap-3 rounded-lg hover:text-primary">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                {(account.name || account.email).trim().charAt(0).toUpperCase() || "U"}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold" title={account.name || account.email}>
                  {account.name || account.email}
                </span>
                <span className="block truncate text-xs text-muted-foreground" title={account.email}>
                  {account.email}
                </span>
              </span>
            </Link>
            <Link href="/parametres" className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold hover:text-primary">
              <Settings className="size-4" /> Mon profil
            </Link>
            {account.isAdmin && (
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                <ShieldCheck className="size-3" /> Administrateur
              </span>
            )}
            <form action={signOut}>
              <button type="submit" className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold hover:text-primary">
                <LogOut className="size-4" /> Se déconnecter
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* En-tête mobile */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border/70 bg-background/95 px-4 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-secondary"
              aria-label="Ouvrir le menu"
            >
              <Menu className="size-5" />
            </button>
            <Link href="/" aria-label="Accueil du site">
              <BrandMark />
            </Link>
          </div>
          <div className="flex items-center gap-1">
            <UserNotificationsBell />
            {account.isAdmin && (
              <Link href="/admin" className={cn(buttonVariants({ variant: "ghost", size: "icon" }))} aria-label="Administration">
                <ShieldCheck className="size-5" />
              </Link>
            )}
            <Link
              href="/parametres"
              className={cn(buttonVariants({ variant: "ghost", size: "icon" }))}
              aria-label="Paramètres"
            >
              <Settings className="size-5" />
            </Link>
            <Link
              href="/entreprise/design"
              className={cn(buttonVariants({ variant: "ghost", size: "icon" }))}
              aria-label="Design des documents"
            >
              <Palette className="size-5" />
            </Link>
            <form action={signOut}>
              <button type="submit" className={cn(buttonVariants({ variant: "ghost", size: "icon" }))} aria-label="Se déconnecter">
                <LogOut className="size-5" />
              </button>
            </form>
          </div>
        </header>
        {locked && (
          <div className="border-b border-warning/40 bg-warning/10 px-4 py-2.5 text-center text-sm">
            Votre abonnement n&apos;est pas actif : activez-le ci-dessous pour accéder à toutes les fonctionnalités.
          </div>
        )}

        <main className="flex-1 pb-24 lg:pb-10">{children}</main>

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
                key={`${item.href}-${i}`}
                href={item.href}
                aria-current={active ? "page" : undefined}
                data-guide={
                  item.href === "/tableau-de-bord"
                    ? "nav-dashboard"
                    : item.href === "/documents"
                      ? "nav-documents"
                      : item.href === "/clients"
                        ? "nav-clients"
                        : item.href === "/abonnement"
                          ? "nav-subscription"
                          : undefined
                }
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
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground sm:text-[15px]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
