import { cn } from "@/lib/utils";

/** Logo FACTURE PRO : une feuille pliée avec un trait ambre (le total). */
export function BrandMark({ className, withText = true }: { className?: string; withText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" fill="hsl(var(--primary))" />
        <path d="M10 7h9l5 5v13a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" fill="#fff" />
        <path d="M19 7v4a1 1 0 0 0 1 1h4" fill="hsl(160 40% 85%)" />
        <rect x="12" y="15" width="8" height="1.6" rx=".8" fill="hsl(160 30% 70%)" />
        <rect x="12" y="18.5" width="6" height="1.6" rx=".8" fill="hsl(160 30% 70%)" />
        <rect x="12" y="22" width="9" height="2.2" rx="1.1" fill="hsl(var(--accent))" />
      </svg>
      {withText && (
        <span className="font-display text-[17px] font-extrabold tracking-tight">
          FACTURE<span className="text-primary"> PRO</span>
        </span>
      )}
    </span>
  );
}
