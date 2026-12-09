"use client";
import * as React from "react";
import { usePathname } from "next/navigation";
import { HelpCircle, X, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGuide } from "./guide-provider";
import { GUIDES } from "./guides";
import { findFreeFloatingPlacement, type FloatingPlacement } from "./floating-placement";

function cssInset(property: "paddingBottom" | "paddingRight"): number {
  if (typeof document === "undefined") return 0;
  const probe = document.createElement("div");
  probe.style.position = "fixed";
  probe.style.visibility = "hidden";
  probe.style.pointerEvents = "none";
  probe.style.setProperty(property === "paddingBottom" ? "padding-bottom" : "padding-right", property === "paddingBottom" ? "env(safe-area-inset-bottom)" : "env(safe-area-inset-right)");
  document.body.appendChild(probe);
  const value = Number.parseFloat(window.getComputedStyle(probe)[property]) || 0;
  probe.remove();
  return value;
}

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  const style = window.getComputedStyle(el);
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.left < window.innerWidth && rect.top < window.innerHeight && style.visibility !== "hidden" && style.display !== "none";
}

export function GuideFab() {
  const { open, startGuide, resumeGuide, progress } = useGuide();
  const pathname = usePathname();
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [placement, setPlacement] = React.useState<FloatingPlacement>({ right: 16, bottom: 80, visible: true });
  const [keyboardInset, setKeyboardInset] = React.useState(0);
  const rootRef = React.useRef<HTMLDivElement | null>(null);

  const recompute = React.useCallback(() => {
    if (typeof window === "undefined" || open) return;
    const safeBottom = cssInset("paddingBottom");
    const safeRight = cssInset("paddingRight");
    const visualViewport = window.visualViewport;
    const layoutHeight = window.innerHeight;
    const visibleHeight = visualViewport?.height || layoutHeight;
    const visibleWidth = visualViewport?.width || window.innerWidth;
    const nextKeyboardInset = Math.max(0, layoutHeight - visibleHeight - (visualViewport?.offsetTop ?? 0));
    setKeyboardInset((previous) => (Math.abs(previous - nextKeyboardInset) < 1 ? previous : Math.round(nextKeyboardInset)));
    const selectors = "button, a[href], input, select, textarea, [role='button'], [role='link'], [data-floating-action], [data-guide], .safe-bottom, [class*='fixed']";
    const obstacles = Array.from(document.querySelectorAll<HTMLElement>(selectors))
      .filter((el) => isVisible(el) && !el.closest("[data-fp-guide-fab]"))
      .map((el) => el.getBoundingClientRect())
      .map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }));
    const next = findFreeFloatingPlacement({
      viewportWidth: visibleWidth,
      viewportHeight: visibleHeight,
      obstacles,
      size: 48,
      margin: 10,
      safeTop: 12,
      safeRight: Math.max(12, safeRight + 12),
      safeBottom: Math.max(12, safeBottom + 12),
      defaultRight: 16,
      preferredBottom: visibleWidth < 1024 ? 80 : 24,
    });
    setPlacement((previous) =>
      previous.right === next.right && previous.bottom === next.bottom && previous.visible === next.visible ? previous : next,
    );
  }, [open]);

  React.useEffect(() => {
    let frame = 0;
    let timer = 0;
    let scheduled = false;
    const schedule = () => {
      if (scheduled) return; // throttle : pas de scan DOM complet à chaque mutation / scroll / touche
      scheduled = true;
      timer = window.setTimeout(() => {
        scheduled = false;
        cancelAnimationFrame(frame);
        frame = window.requestAnimationFrame(recompute);
      }, 120);
    };
    const scheduleOnScroll = (event: Event) => {
      const target = event.target;
      // Scroll interne du panneau d'aide : ne pas déplacer le bouton pendant la lecture.
      if (target instanceof Node && rootRef.current?.contains(target)) return;
      schedule();
    };
    schedule();
    window.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", schedule);
    window.addEventListener("scroll", scheduleOnScroll, true);
    window.addEventListener("focusin", schedule);
    window.addEventListener("focusout", schedule);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);

    let resizeObserver: ResizeObserver | null = null;
    let mutationObserver: MutationObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(schedule);
      resizeObserver.observe(document.body);
      resizeObserver.observe(document.documentElement);
    }
    if (typeof MutationObserver !== "undefined") {
      mutationObserver = new MutationObserver(schedule);
      mutationObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "style", "hidden", "aria-hidden", "open", "disabled"],
      });
    }
    return () => {
      scheduled = false;
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", schedule);
      window.removeEventListener("scroll", scheduleOnScroll, true);
      window.removeEventListener("focusin", schedule);
      window.removeEventListener("focusout", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [recompute, pathname, panelOpen, open]);

  React.useEffect(() => {
    setPanelOpen(false);
  }, [pathname]);

  if (open || !placement.visible) return null;

  return (
    <div ref={rootRef} data-fp-guide-fab>
      <button
        type="button"
        onClick={() => setPanelOpen((value) => !value)}
        className={cn(
          "fixed z-[90] flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95 sm:hover:scale-105",
          "bottom-20 right-4 lg:bottom-6", // fallback si les styles dynamiques ne sont pas encore mesurés
        )}
        style={{ right: placement.right, bottom: placement.bottom + keyboardInset }}
        aria-label="Ouvrir l'assistant de guidage"
        aria-expanded={panelOpen}
      >
        {panelOpen ? <X className="size-5" /> : <HelpCircle className="size-5" />}
      </button>

      {panelOpen && (
        <div
          id="fp-guide-panel"
          className="safe-bottom fixed z-[90] max-h-[min(70dvh,calc(100dvh-8rem))] w-[min(90vw,340px)] overflow-y-auto rounded-xl border bg-card p-4 shadow-xl"
          style={{
            right: Math.min(placement.right, 16),
            bottom: placement.bottom + keyboardInset + 56,
          }}
        >
          <div className="mb-3 flex items-center gap-2">
            <BookOpen className="size-4 text-primary" />
            <p className="font-display text-sm font-bold">Aide & guidage</p>
          </div>
          <p className="mb-3 text-xs text-muted-foreground">Choisissez un guide pour être accompagné étape par étape.</p>
          <ul className="space-y-2">
            {GUIDES.map((guide) => {
              const done = progress?.completedAt?.includes(guide.id);
              const started = progress?.startedAt?.includes(guide.id);
              return (
                <li key={guide.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (started && !done) resumeGuide(guide.id);
                      else void startGuide(guide.id);
                      setPanelOpen(false);
                    }}
                    className="w-full rounded-lg border px-3 py-2 text-left text-sm hover:bg-secondary"
                  >
                    <span className="font-medium">{guide.title}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {done ? "Terminé" : started ? "En cours" : guide.description}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Le guidage met en évidence les éléments de l&apos;écran. Vous pouvez le quitter à tout moment.
          </p>
        </div>
      )}
    </div>
  );
}
