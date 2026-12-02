import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  children,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center rounded-2xl border border-dashed bg-card/50 px-6 py-12 text-center", className)}>
      <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Icon className="size-6" />
      </div>
      <h2 className="mt-4 font-display text-lg font-bold">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-muted-foreground">{description}</p>
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

/** Bandeau indiquant honnêtement qu'une fonctionnalité dépend d'une phase future. */
export function PhaseNotice({ phase, children }: { phase: number; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-sm">
      <span className="mt-0.5 shrink-0 rounded-md bg-warning/25 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[hsl(30_70%_24%)]">
        Phase {phase}
      </span>
      <p className="text-foreground/80">{children}</p>
    </div>
  );
}
