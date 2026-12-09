import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function AdminTitle({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  href,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  tone?: "default" | "success" | "warning" | "danger";
  href?: string;
}) {
  const body = (
    <div className="flex h-full flex-col rounded-xl border bg-card p-4 shadow-card transition-colors hover:border-primary/30">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-muted-foreground">{label}</p>
        <Icon
          className={cn(
            "size-4",
            tone === "success" && "text-success",
            tone === "warning" && "text-warning",
            tone === "danger" && "text-destructive",
            tone === "default" && "text-primary",
          )}
        />
      </div>
      <p className="tabular mt-2 font-display text-2xl font-extrabold">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border bg-card shadow-card", className)}>
      <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <h2 className="font-display text-[15px] font-bold">{title}</h2>
        {action}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function EmptyRow({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

/** Onglets de filtre basés sur l'URL (fonctionnent sans JavaScript). */
export function FilterTabs({
  base,
  param,
  current,
  options,
  extra = {},
}: {
  base: string;
  param: string;
  current: string;
  options: { value: string; label: string }[];
  extra?: Record<string, string | undefined>;
}) {
  return (
    <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1" role="tablist">
      {options.map((o) => {
        const qs = new URLSearchParams();
        Object.entries(extra).forEach(([k, v]) => v && qs.set(k, v));
        qs.set(param, o.value);
        const on = o.value === current;
        return (
          <Link
            key={o.value}
            role="tab"
            aria-selected={on}
            href={`${base}?${qs.toString()}`}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
              on ? "border-ink bg-ink text-white" : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </Link>
        );
      })}
    </div>
  );
}

export function Pagination({
  base,
  page,
  total,
  pageSize,
  params = {},
}: {
  base: string;
  page: number;
  total: number;
  pageSize: number;
  params?: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p: number) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v && qs.set(k, v));
    qs.set("page", String(p));
    return `${base}?${qs.toString()}`;
  };
  return (
    <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
      <span className="text-muted-foreground">
        Page {page} sur {pages} · {total} résultat{total > 1 ? "s" : ""}
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className="inline-flex h-9 items-center gap-1 rounded-lg border bg-card px-3 hover:bg-secondary">
            <ChevronLeft className="size-4" /> Précédente
          </Link>
        ) : null}
        {page < pages ? (
          <Link href={href(page + 1)} className="inline-flex h-9 items-center gap-1 rounded-lg border bg-card px-3 hover:bg-secondary">
            Suivante <ChevronRight className="size-4" />
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

/**
 * Tableau responsive : vrai tableau sur ordinateur, liste de cartes sur mobile
 * (aucun défilement horizontal sur téléphone).
 */
export function ResponsiveTable<T>({
  rows,
  columns,
  rowKey,
  empty,
}: {
  rows: T[];
  columns: { header: string; cell: (r: T) => React.ReactNode; className?: string; primary?: boolean }[];
  rowKey: (r: T) => string;
  empty: string;
}) {
  if (rows.length === 0) return <EmptyRow>{empty}</EmptyRow>;
  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              {columns.map((c) => (
                <th key={c.header} scope="col" className={cn("whitespace-nowrap px-4 py-2.5 font-semibold", c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={rowKey(r)} className="hover:bg-secondary/30">
                {columns.map((c) => (
                  <td key={c.header} className={cn("px-4 py-3 align-middle", c.className)}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-2 md:hidden">
        {rows.map((r) => (
          <li key={rowKey(r)} className="rounded-xl border bg-card p-3.5 text-sm">
            {columns.map((c) =>
              c.primary ? (
                <div key={c.header} className="mb-2">
                  {c.cell(r)}
                </div>
              ) : (
                <div key={c.header} className="flex items-start justify-between gap-3 py-0.5">
                  <span className="shrink-0 text-xs text-muted-foreground">{c.header}</span>
                  <span className="min-w-0 break-words text-right">{c.cell(r)}</span>
                </div>
              ),
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
