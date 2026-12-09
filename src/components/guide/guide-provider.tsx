"use client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { X, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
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

  const step = activeGuide?.steps[stepIndex];

  React.useEffect(() => {
    if (!open || !step?.target) {
      setRect(null);
      return;
    }
    const update = () => {
      const el = document.querySelector(`[data-guide="${step.target}"]`);
      if (!el) {
        setRect(null);
        return;
      }
      setRect(el.getBoundingClientRect());
    };
    const scrollAndMeasure = () => {
      const el = document.querySelector(`[data-guide="${step.target}"]`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      update();
    };
    scrollAndMeasure();
    const timer = window.setTimeout(scrollAndMeasure, 300);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, step?.target, stepIndex, pathname]);

  if (!open || !activeGuide || !step) return null;

  const pct = Math.round(((stepIndex + 1) / activeGuide.steps.length) * 100);
  const targetInBottomHalf = rect ? rect.top > window.innerHeight * 0.55 : false;

  return (
    <div className="fixed inset-0 z-[100]" aria-live="polite">
      {/* backdrop */}
      <div className="absolute inset-0 bg-black/45" onClick={() => endGuide(false)} />
      {/* highlight */}
      {rect && (
        <div
          className="pointer-events-none absolute rounded-lg ring-4 ring-primary ring-offset-2 ring-offset-transparent transition-all"
          style={{ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }}
        />
      )}
      {/* panel */}
      <div
        className={cn(
          "fixed left-4 right-4 mx-auto max-w-md rounded-xl border bg-card p-4 shadow-xl sm:left-auto sm:right-6 sm:w-[390px]",
          targetInBottomHalf ? "top-16 sm:top-20" : "bottom-6 sm:bottom-auto sm:top-24",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-primary">
              Étape {stepIndex + 1} sur {activeGuide.steps.length}
            </p>
            <h3 className="font-display text-lg font-bold">{step.title}</h3>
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
