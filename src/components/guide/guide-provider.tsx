"use client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FIRST_GUIDE_ID, GUIDES, type GuideDef } from "./guides";
import { loadGuideProgressAction, saveGuideProgressAction, type GuideProgressState } from "@/app/(app)/guide/actions";

interface GuideContextValue {
  open: boolean;
  setOpen: (v: boolean) => void;
  activeGuide: GuideDef | null;
  stepIndex: number;
  progress: GuideProgressState | null;
  startGuide: (guideId: string, initialStep?: number) => void;
  resumeGuide: (guideId: string) => void;
  nextStep: () => void;
  prevStep: () => void;
  endGuide: (markComplete?: boolean) => void;
  refreshProgress: () => Promise<void>;
}

const GuideCtx = React.createContext<GuideContextValue | null>(null);

export function useGuide() {
  const ctx = React.useContext(GuideCtx);
  if (!ctx) throw new Error("useGuide must be used within GuideProvider");
  return ctx;
}

export function GuideProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [activeGuideId, setActiveGuideId] = React.useState<string | null>(null);
  const [stepIndex, setStepIndex] = React.useState(0);
  const [progress, setProgress] = React.useState<GuideProgressState | null>(null);
  const [welcomePrompt, setWelcomePrompt] = React.useState(false);

  const activeGuide = React.useMemo(
    () => (activeGuideId ? GUIDES.find((g) => g.id === activeGuideId) ?? null : null),
    [activeGuideId],
  );

  const refreshProgress = React.useCallback(async () => {
    const p = await loadGuideProgressAction();
    setProgress(p);
  }, []);

  React.useEffect(() => {
    void refreshProgress();
  }, [refreshProgress]);

  React.useEffect(() => {
    if (!progress) return;
    const already =
      progress.startedAt.includes(FIRST_GUIDE_ID) ||
      progress.completedAt.includes(FIRST_GUIDE_ID) ||
      progress.ignoredAt.includes(FIRST_GUIDE_ID);
    setWelcomePrompt(!already);
  }, [progress]);

  const dismissWelcomePrompt = React.useCallback(async () => {
    setWelcomePrompt(false);
    await saveGuideProgressAction({ guideId: FIRST_GUIDE_ID, step: 0, action: "ignore" });
    await refreshProgress();
  }, [refreshProgress]);

  const startGuide = React.useCallback(
    async (guideId: string, initialStep = 0) => {
      const g = GUIDES.find((item) => item.id === guideId);
      const bounded = g ? Math.max(0, Math.min(g.steps.length - 1, initialStep)) : 0;
      setWelcomePrompt(false);
      setActiveGuideId(guideId);
      setStepIndex(bounded);
      setOpen(true);
      await saveGuideProgressAction({ guideId, step: bounded, action: "start" });
      await refreshProgress();
    },
    [refreshProgress],
  );

  const resumeGuide = React.useCallback(
    (guideId: string) => {
      const step = progress?.lastGuide === guideId ? progress.lastStep : 0;
      void startGuide(guideId, step);
    },
    [progress, startGuide],
  );

  const endGuide = React.useCallback(
    async (markComplete = false) => {
      if (!activeGuideId) {
        setOpen(false);
        return;
      }
      await saveGuideProgressAction({
        guideId: activeGuideId,
        step: stepIndex,
        action: markComplete ? "complete" : "ignore",
      });
      setActiveGuideId(null);
      setStepIndex(0);
      setOpen(false);
      await refreshProgress();
    },
    [activeGuideId, stepIndex, refreshProgress],
  );

  const nextStep = React.useCallback(async () => {
    if (!activeGuide) return;
    const next = stepIndex + 1;
    if (next >= activeGuide.steps.length) {
      await endGuide(true);
      return;
    }
    setStepIndex(next);
    await saveGuideProgressAction({ guideId: activeGuide.id, step: next, action: "step" });
    await refreshProgress();
  }, [activeGuide, stepIndex, endGuide, refreshProgress]);

  const prevStep = React.useCallback(async () => {
    if (!activeGuide) return;
    const prev = Math.max(0, stepIndex - 1);
    setStepIndex(prev);
    await saveGuideProgressAction({ guideId: activeGuide.id, step: prev, action: "step" });
    await refreshProgress();
  }, [activeGuide, stepIndex, refreshProgress]);

  // Navigate if step requires href and we're not there
  React.useEffect(() => {
    if (!activeGuide) return;
    const step = activeGuide.steps[stepIndex];
    const targetPath = step?.href?.split("?")[0];
    if (targetPath && step.href && pathname !== targetPath && !pathname.startsWith(targetPath + "/")) {
      router.push(step.href);
    }
  }, [activeGuide, stepIndex, pathname, router]);

  return (
    <GuideCtx.Provider
      value={{ open, setOpen, activeGuide, stepIndex, progress, startGuide, resumeGuide, nextStep, prevStep, endGuide, refreshProgress }}
    >
      {children}
      {welcomePrompt && !open && (
        <div className="fixed inset-0 z-[99] flex items-center justify-center bg-black/45 p-4" role="dialog" aria-label="Guide de démarrage">
          <div className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-xl">
            <h2 className="font-display text-xl font-bold">Découvrir FACTURE PRO ?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Un guide court vous accompagne : entreprise, client, devis, facture, PDF, WhatsApp.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" onClick={() => void startGuide(FIRST_GUIDE_ID)}>
                Démarrer le guide
              </Button>
              <Button type="button" variant="outline" onClick={() => void dismissWelcomePrompt()}>
                Ignorer pour l&apos;instant
              </Button>
            </div>
          </div>
        </div>
      )}
      <GuideOverlay />
    </GuideCtx.Provider>
  );
}

function GuideOverlay() {
  const { open, activeGuide, stepIndex, nextStep, prevStep, endGuide } = useGuide();
  const pathname = usePathname();
  const [rect, setRect] = React.useState<DOMRect | null>(null);
  const [viewport, setViewport] = React.useState({ width: 0, height: 0 });

  const step = activeGuide?.steps[stepIndex];

  React.useEffect(() => {
    if (!open || !step?.target) {
      setRect(null);
      return;
    }
    let disposed = false;
    const timers: number[] = [];
    const target = step.target;

    const findVisible = (): HTMLElement | null => {
      const nodes = Array.from(document.querySelectorAll<HTMLElement>(`[data-guide="${target}"]`));
      return (
        nodes.find((el) => {
          const r = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && style.display !== "none";
        }) ?? null
      );
    };

    const measure = () => {
      if (disposed) return;
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      const el = findVisible();
      if (!el) {
        setRect(null);
        return;
      }
      setRect(el.getBoundingClientRect());
    };

    const reveal = (shouldScroll: boolean) => {
      if (disposed) return;
      const el = findVisible();
      if (!el) {
        // L'élément est peut-être dans le menu mobile fermé : on demande son ouverture.
        window.dispatchEvent(new CustomEvent("fp:open-guide-menu"));
        return;
      }
      if (shouldScroll) el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      measure();
    };

    reveal(true);
    // Laisse le temps à la navigation, aux animations et aux composants dynamiques.
    for (const delay of [180, 420, 800, 1300, 2000]) {
      timers.push(window.setTimeout(() => reveal(false), delay));
    }
    const onResize = () => measure();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", measure, true);
    return () => {
      disposed = true;
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, step?.target, stepIndex, pathname]);

  if (!open || !activeGuide || !step) return null;

  const pct = Math.round(((stepIndex + 1) / activeGuide.steps.length) * 100);
  const targetInBottomHalf = rect ? rect.top > (viewport.height || 800) * 0.5 : false;
  const spotlightPad = 6;

  return (
    <div className="fixed inset-0 z-[100]" aria-live="polite">
      {/* Zone cliquable hors spotlight : quitter le guide. */}
      <button
        type="button"
        aria-label="Fermer le tutoriel"
        className="absolute inset-0 cursor-default bg-black/55"
        onClick={() => endGuide(false)}
      />
      {rect && (
        <button
          type="button"
          aria-label="Élément mis en évidence. Cliquez pour continuer."
          onClick={() => void nextStep()}
          className="absolute cursor-pointer rounded-xl ring-2 ring-primary ring-offset-2 ring-offset-transparent transition-all duration-200"
          style={{
            top: Math.max(4, rect.top - spotlightPad),
            left: Math.max(4, rect.left - spotlightPad),
            width: Math.min(rect.width + spotlightPad * 2, (viewport.width || window.innerWidth) - 8),
            height: rect.height + spotlightPad * 2,
            boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
            background: "transparent",
          }}
        />
      )}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Étape ${stepIndex + 1} sur ${activeGuide.steps.length}`}
        className={cn(
          "fixed z-[102] w-auto rounded-xl border bg-card p-4 text-foreground shadow-2xl",
          "left-3 right-3 max-h-[min(58dvh,420px)] overflow-y-auto",
          rect
            ? targetInBottomHalf
              ? "bottom-20 sm:bottom-auto sm:top-20 sm:left-auto sm:right-6 sm:w-[390px]"
              : "top-20 sm:top-auto sm:bottom-6 sm:left-auto sm:right-6 sm:w-[390px]"
            : "bottom-20 left-1/2 max-w-md -translate-x-1/2 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-primary">
              Étape {stepIndex + 1} sur {activeGuide.steps.length}
            </p>
            <h3 className="font-display text-lg font-bold leading-snug">{step.title}</h3>
          </div>
          <button type="button" onClick={() => endGuide(false)} aria-label="Fermer le tutoriel" className="rounded-md p-1.5 hover:bg-secondary">
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
          <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={prevStep} disabled={stepIndex === 0}>
            <ChevronLeft /> Précédent
          </Button>
          <Button type="button" size="sm" onClick={nextStep}>
            {stepIndex === activeGuide.steps.length - 1 ? "Terminer" : "Suivant"} <ChevronRight />
          </Button>
          {stepIndex < activeGuide.steps.length - 1 && (
            <Button type="button" variant="ghost" size="sm" onClick={nextStep}>
              Passer
            </Button>
          )}
          <button type="button" onClick={() => endGuide(false)} className="ml-auto text-xs text-muted-foreground hover:underline">
            Quitter
          </button>
        </div>
      </div>
    </div>
  );
}
