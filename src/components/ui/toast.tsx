"use client";
/** Notifications légères (confirmation, erreur). Sans dépendance externe. */
import * as React from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastKind = "success" | "error" | "info";
interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  description?: string;
}

const ToastContext = React.createContext<((t: Omit<ToastItem, "id">) => void) | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const counter = React.useRef(0);

  const dismiss = React.useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const push = React.useCallback(
    (t: Omit<ToastItem, "id">) => {
      const id = ++counter.current;
      setItems((l) => [...l.slice(-2), { ...t, id }]);
      window.setTimeout(() => dismiss(id), t.kind === "error" ? 7000 : 4000);
    },
    [dismiss],
  );

  const icons = { success: CheckCircle2, error: AlertTriangle, info: Info };
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-24 z-[130] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:bottom-6 sm:right-4 sm:w-[360px]"
      >
        {items.map((t) => {
          const Icon = icons[t.kind];
          return (
            <div
              key={t.id}
              role={t.kind === "error" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto flex w-full max-w-sm animate-fade-up items-start gap-3 rounded-xl border p-3.5 shadow-lift",
                t.kind === "success" && "border-success/40 bg-success text-success-foreground",
                t.kind === "error" && "border-destructive/30 bg-card text-card-foreground",
                t.kind === "info" && "bg-card text-card-foreground",
              )}
            >
              <Icon
                className={cn(
                  "mt-0.5 size-5 shrink-0",
                  t.kind === "success" && "text-white",
                  t.kind === "error" && "text-destructive",
                  t.kind === "info" && "text-primary",
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t.title}</p>
                {t.description && (
                  <p className={cn("mt-0.5 text-[13px]", t.kind === "success" ? "text-white/80" : "text-muted-foreground")}>
                    {t.description}
                  </p>
                )}
              </div>
              <button
                onClick={() => dismiss(t.id)}
                className={cn(
                  "rounded-md p-1",
                  t.kind === "success" ? "text-white/75 hover:bg-white/15 hover:text-white" : "text-muted-foreground hover:bg-secondary",
                )}
                aria-label="Fermer la notification"
              >
                <X className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast doit être utilisé dans <ToastProvider>");
  return ctx;
}
