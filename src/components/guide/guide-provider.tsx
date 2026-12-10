"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X, ChevronLeft, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FIRST_GUIDE_ID, GUIDES, type GuideDef, type GuidePhase, type GuideStep } from "./guides";
import { loadGuideProgressAction, saveGuideProgressAction, type GuideProgressState } from "@/app/(app)/guide/actions";

interface GuideContextValue {
  open: boolean;
  setOpen: (v: boolean) => void;
  activeGuide: GuideDef | null;
  stepIndex: number;
  phaseIndex: number;
  progress: GuideProgressState | null;
  startGuide: (guideId: string, initialStep?: number) => void;
  resumeGuide: (guideId: string) => void;
  nextStep: () => void;
  prevStep: () => void;
  endGuide: (markComplete?: boolean) => void;
  refreshProgress: () => Promise<void>;
}

function closeTemporaryPanels() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("fp:close-guide-notifications"));
  window.dispatchEvent(new CustomEvent("fp:close-guide-menu"));
}

function phasesOf(step: GuideStep | undefined): GuidePhase[] {
  if (!step) return [];
  if (step.phases?.length) return step.phases;
  return [
    {
      id: `${step.id}-main`,
      title: step.title,
      body: step.body,
      target: step.target,
      href: step.href,
    },
  ];
}

function phaseAt(step: GuideStep | undefined, phaseIndex: number): GuidePhase | null {
  const phases = phasesOf(step);
  return phases[Math.max(0, Math.min(phases.length - 1, phaseIndex))] ?? null;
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
  const searchParams = useSearchParams();
  const queryKey = searchParams.toString();
  const [open, setOpen] = React.useState(false);
  const [activeGuideId, setActiveGuideId] = React.useState<string | null>(null);
  const [stepIndex, setStepIndex] = React.useState(0);
  const [phaseIndex, setPhaseIndex] = React.useState(0);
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
      closeTemporaryPanels();
      setWelcomePrompt(false);
      setActiveGuideId(guideId);
      setStepIndex(bounded);
      setPhaseIndex(0);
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
        closeTemporaryPanels();
        setOpen(false);
        setPhaseIndex(0);
        return;
      }
      await saveGuideProgressAction({
        guideId: activeGuideId,
        step: stepIndex,
        action: markComplete ? "complete" : "ignore",
      });
      closeTemporaryPanels();
      setActiveGuideId(null);
      setStepIndex(0);
      setPhaseIndex(0);
      setOpen(false);
      await refreshProgress();
    },
    [activeGuideId, stepIndex, refreshProgress],
  );

  const nextStep = React.useCallback(async () => {
    if (!activeGuide) return;
    closeTemporaryPanels();
    const currentStep = activeGuide.steps[stepIndex];
    const phases = phasesOf(currentStep);

    // Phases internes d'une même étape (menu → page → action/champ…), sans ajouter d'étape.
    if (phaseIndex + 1 < phases.length) {
      setPhaseIndex((value) => value + 1);
      await saveGuideProgressAction({ guideId: activeGuide.id, step: stepIndex, action: "step" });
      return;
    }

    const next = stepIndex + 1;
    if (next >= activeGuide.steps.length) {
      await endGuide(true);
      return;
    }
    setStepIndex(next);
    setPhaseIndex(0);
    await saveGuideProgressAction({ guideId: activeGuide.id, step: next, action: "step" });
    await refreshProgress();
  }, [activeGuide, stepIndex, phaseIndex, endGuide, refreshProgress]);

  const prevStep = React.useCallback(async () => {
    if (!activeGuide) return;
    closeTemporaryPanels();
    if (phaseIndex > 0) {
      setPhaseIndex((value) => Math.max(0, value - 1));
      await saveGuideProgressAction({ guideId: activeGuide.id, step: stepIndex, action: "step" });
      return;
    }
    if (stepIndex === 0) return;
    const prev = stepIndex - 1;
    const previousPhases = phasesOf(activeGuide.steps[prev]);
    setStepIndex(prev);
    setPhaseIndex(Math.max(0, previousPhases.length - 1));
    await saveGuideProgressAction({ guideId: activeGuide.id, step: prev, action: "step" });
    await refreshProgress();
  }, [activeGuide, stepIndex, phaseIndex, refreshProgress]);

  // Navigate if phase requires href (path + query) and we're not there
  React.useEffect(() => {
    if (!activeGuide) return;
    const phase = phaseAt(activeGuide.steps[stepIndex], phaseIndex);
    const href = phase?.href;
    if (!href) return;

    // Base arbitraire : uniquement pour parser les href internes de façon fiable.
    const targetUrl = new URL(href, "http://facture-pro.local");
    const targetPath = targetUrl.pathname;
    const pathMatches = pathname === targetPath || pathname.startsWith(targetPath + "/");
    let queryMatches = true;
    targetUrl.searchParams.forEach((value, key) => {
      if (searchParams.get(key) !== value) queryMatches = false;
    });
    if (!pathMatches || !queryMatches) router.push(href);
  }, [activeGuide, stepIndex, phaseIndex, pathname, queryKey, router, searchParams]);

  return (
    <GuideCtx.Provider
      value={{ open, setOpen, activeGuide, stepIndex, phaseIndex, progress, startGuide, resumeGuide, nextStep, prevStep, endGuide, refreshProgress }}
    >
      {children}
      {welcomePrompt && !open && (
        <div className="fixed inset-0 z-[99] flex items-center justify-center bg-black/45 p-4" role="dialog" aria-label="Guide de démarrage">
          <div className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-xl">
            <h2 className="font-display text-xl font-bold">Découvrir FACTURE PRO ?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Un parcours clair vous montre concrètement comment configurer votre entreprise, ajouter un client, créer un devis, facturer et envoyer.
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

function clampNumber(value: number, min: number, max: number): number {
  return max < min ? min : Math.max(min, Math.min(value, max));
}

/** Rayon réellement rendu du coin supérieur gauche, converti en pixels. */
function scrollTargetIntoView(el: HTMLElement): void {
  el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
  // `scrollIntoView` ne suffit pas toujours pour un contenu déjà rendu dans un
  // conteneur `overflow-y-auto` (menu mobile, tableau, panneau) : scroller les parents aussi.
  let parent = el.parentElement;
  while (parent && parent !== document.body) {
    if (parent.scrollHeight > parent.clientHeight + 1 || parent.scrollWidth > parent.clientWidth + 1) {
      const pr = parent.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (r.top < pr.top + 8) parent.scrollTop -= pr.top + 8 - r.top;
      else if (r.bottom > pr.bottom - 8) parent.scrollTop += r.bottom - (pr.bottom - 8);
      if (r.left < pr.left + 8) parent.scrollLeft -= pr.left + 8 - r.left;
      else if (r.right > pr.right - 8) parent.scrollLeft += r.right - (pr.right - 8);
    }
    parent = parent.parentElement;
  }
}

function readBorderRadius(style: CSSStyleDeclaration, el: HTMLElement): number {
  const raw = style.borderTopLeftRadius || style.borderRadius || "0";
  const rect = el.getBoundingClientRect();
  const maxRadius = Math.max(0, Math.min(rect.width, rect.height) / 2);
  if (raw.endsWith("%")) {
    const percent = Number.parseFloat(raw) || 0;
    return Math.min(maxRadius, Math.max(0, percent / 100) * Math.min(rect.width, rect.height));
  }
  return Math.min(maxRadius, Math.max(0, Number.parseFloat(raw) || 0));
}

/** Place la bulle sans la faire chevaucher la cible si un espace haut/bas/côté existe. */
function computeBubbleLayout(
  rect: DOMRect | null,
  vw: number,
  vh: number,
  bubbleWidth: number,
  bubbleHeight: number,
): {
  top: number;
  left: number;
  maxHeight: number;
  arrowX: number;
  arrowSide: "top" | "bottom" | null;
} {
  const margin = 12;
  const gap = 14;
  const safeTop = vw < 1024 ? 64 : margin;
  const safeBottom = vw < 640 ? 112 : 88;
  const maxHeightCap = Math.max(120, Math.min(420, Math.floor(vh * 0.52)));
  const renderedHeight = Math.min(bubbleHeight || 240, maxHeightCap);

  if (!rect) {
    const height = Math.min(renderedHeight, Math.max(120, vh - safeTop - safeBottom));
    return {
      top: clampNumber((vh - height) / 2, safeTop, vh - safeBottom - height),
      left: clampNumber((vw - bubbleWidth) / 2, margin, vw - bubbleWidth - margin),
      maxHeight: maxHeightCap,
      arrowX: bubbleWidth / 2,
      arrowSide: null,
    };
  }

  const rTop = Math.max(0, rect.top);
  const rBottom = Math.min(vh, rect.top + rect.height);
  const rLeft = Math.max(0, rect.left);
  const rRight = Math.min(vw, rect.left + rect.width);
  const centerX = rLeft + Math.max(0, rRight - rLeft) / 2;
  let left = clampNumber(centerX - bubbleWidth / 2, margin, vw - bubbleWidth - margin);
  let top = safeTop;
  let maxHeight = maxHeightCap;
  let arrowSide: "top" | "bottom" | null = "top";
  let arrowX = bubbleWidth / 2;

  const spaceBelow = vh - safeBottom - rBottom - gap;
  const spaceAbove = rTop - safeTop - gap;

  if (spaceBelow >= renderedHeight) {
    top = rBottom + gap;
    arrowSide = "top";
  } else if (spaceAbove >= renderedHeight) {
    top = rTop - gap - renderedHeight;
    arrowSide = "bottom";
  } else if (spaceBelow >= spaceAbove && spaceBelow > 0) {
    // Si la place est juste, réduire la hauteur scrollable interne plutôt que masquer la cible.
    maxHeight = Math.min(maxHeightCap, spaceBelow);
    top = rBottom + gap;
    arrowSide = "top";
  } else if (spaceAbove > 0) {
    maxHeight = Math.min(maxHeightCap, spaceAbove);
    const availableHeight = Math.min(renderedHeight, maxHeight);
    top = rTop - gap - availableHeight;
    arrowSide = "bottom";
  } else {
    // Écrans très courts / cible très haute : chercher un espace latéral avant le dernier recours.
    const spaceRight = vw - margin - rRight - gap;
    const spaceLeft = rLeft - margin - gap;
    const verticalTop = clampNumber(
      rTop + rect.height / 2 - renderedHeight / 2,
      safeTop,
      vh - safeBottom - renderedHeight,
    );
    if (spaceRight >= bubbleWidth) {
      left = rRight + gap;
      top = verticalTop;
      arrowSide = null;
    } else if (spaceLeft >= bubbleWidth) {
      left = rLeft - gap - bubbleWidth;
      top = verticalTop;
      arrowSide = null;
    } else {
      // Impossible d'éviter tout chevauchement dans une très petite zone : garder la bulle dans l'écran.
      top = clampNumber(verticalTop, safeTop, vh - safeBottom - renderedHeight);
      arrowSide = null;
    }
  }

  arrowX = clampNumber(centerX - left, 20, bubbleWidth - 20);
  return {
    top: Math.round(top),
    left: Math.round(left),
    maxHeight,
    arrowX,
    arrowSide,
  };
}

function GuideOverlay() {
  const { open, activeGuide, stepIndex, phaseIndex, nextStep, prevStep, endGuide } = useGuide();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryKey = searchParams.toString();
  const [rect, setRect] = React.useState<DOMRect | null>(null);
  const [rectKey, setRectKey] = React.useState("");
  const [targetRadius, setTargetRadius] = React.useState(0);
  const [viewport, setViewport] = React.useState({ width: 0, height: 0 });
  const [bubbleHeight, setBubbleHeight] = React.useState(240);
  const bubbleRef = React.useRef<HTMLDivElement | null>(null);

  const currentStep = activeGuide?.steps[stepIndex];
  const phase = phaseAt(currentStep, phaseIndex);
  const targetNames = phase?.target ? [phase.target, ...(phase.targetFallbacks ?? [])] : [];
  const targetsKey = targetNames.join("|");

  React.useEffect(() => {
    if (!open || !targetsKey) {
      setRect(null);
      setRectKey("");
      setTargetRadius(0);
      return;
    }
    // Ne jamais conserver le spotlight de l'étape précédente pendant la recherche.
    setRect(null);
    setRectKey("");
    setTargetRadius(0);
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;
    const timers: number[] = [];
    const names = targetsKey.split("|");

    const isVisible = (el: HTMLElement): boolean => {
      const r = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      if (r.width <= 0 || r.height <= 0 || el.getClientRects().length === 0) return false;
      if (style.visibility !== "visible" && style.visibility !== "") return false;
      if (style.display === "none") return false;
      // Filtre aussi les ancêtres `display:none`, conteneurs masqués et éléments inertes.
      if (el.checkVisibility?.({ checkOpacity: false, checkVisibilityCSS: true }) === false) return false;
      return true;
    };

    const findVisible = (): HTMLElement | null => {
      const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-guide]"));
      // Ordre des cibles = cible principale puis secours, et non ordre du DOM.
      for (const name of names) {
        const match = nodes.find((el) => el.dataset.guide === name && isVisible(el));
        if (match) return match;
      }
      return null;
    };

    const measure = () => {
      if (disposed) return;
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      const el = findVisible();
      if (!el) {
        resizeObserver?.disconnect();
        setRect(null);
        setRectKey("");
        setTargetRadius(0);
        return;
      }
      const style = window.getComputedStyle(el);
      setRect(el.getBoundingClientRect());
      setRectKey(targetsKey);
      setTargetRadius(readBorderRadius(style, el));
      // La cible réellement éclairée peut différer du sélecteur principal ou d'un secours.
    };

    const reveal = (shouldScroll: boolean) => {
      if (disposed) return;
      // Les cibles `nav-*` vivent souvent dans le tiroir mobile : l'ouvrir avant la recherche.
      if (names.some((name) => name.startsWith("nav-"))) {
        window.dispatchEvent(new CustomEvent("fp:open-guide-menu"));
      }
      const el = findVisible();
      if (!el) {
        setRect(null);
        setRectKey("");
        setTargetRadius(0);
        // Élément dynamique / menu fermé : ouvrir le conteneur puis réessayer sans cibler au mauvais endroit.
        window.dispatchEvent(new CustomEvent("fp:open-guide-menu"));
        if (names.includes("notifications-panel")) {
          window.dispatchEvent(new CustomEvent("fp:open-guide-notifications"));
        }
        return;
      }
      resizeObserver?.disconnect();
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => measure());
        resizeObserver.observe(el);
      }
      if (shouldScroll) scrollTargetIntoView(el);
      measure();
    };

    reveal(true);
    // Laisse le temps à la navigation, aux animations et aux composants dynamiques ;
    // re-scroll à chaque retry : menu ouvert / composant monté / contenu asynchrone / scroll interne.
    for (const delay of [180, 420, 800, 1300, 2000]) {
      timers.push(window.setTimeout(() => reveal(true), delay));
    }
    const onResize = () => measure();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", measure, true);
    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, targetsKey, stepIndex, phaseIndex, pathname, queryKey]);

  const vw = viewport.width || (typeof window !== "undefined" ? window.innerWidth : 1024);
  const vh = viewport.height || 800;
  const bubbleWidth = Math.max(200, Math.min(340, vw - 24));

  React.useLayoutEffect(() => {
    if (!open || !bubbleRef.current) return;
    const node = bubbleRef.current;
    const measured = Math.max(node.getBoundingClientRect().height, node.scrollHeight);
    if (measured > 0 && Math.abs(measured - bubbleHeight) > 1) setBubbleHeight(measured);
  }, [open, rect, stepIndex, phaseIndex, bubbleHeight, vw, vh, bubbleWidth, phase?.id]);

  if (!open || !activeGuide || !currentStep || !phase) return null;

  const total = activeGuide.steps.length;
  const last = stepIndex === total - 1;
  const pct = Math.round(((stepIndex + 1) / total) * 100);
  const activeRect = rect && rectKey === targetsKey ? rect : null;
  const spotlightPad = activeRect ? clampNumber(Math.min(activeRect.width, activeRect.height) * 0.06, 4, 10) : 6;
  const layout = computeBubbleLayout(activeRect, vw, vh, bubbleWidth, bubbleHeight);

  const close = () => void endGuide(false);
  const spotTop = activeRect ? Math.max(4, activeRect.top - spotlightPad) : 0;
  const spotLeft = activeRect ? Math.max(4, activeRect.left - spotlightPad) : 0;
  const spotWidth = activeRect ? activeRect.width + spotlightPad * 2 : 0;
  const spotHeight = activeRect ? activeRect.height + spotlightPad * 2 : 0;
  const spotRadius = activeRect ? clampNumber(targetRadius + spotlightPad, 0, Math.min(spotWidth, spotHeight) / 2) : 0;
  const barAtTop = activeRect ? activeRect.top + activeRect.height > vh - 112 : false;
  const dim = "pointer-events-auto absolute cursor-default bg-transparent";
  const maskId = "fp-guide-spotlight-mask";

  return (
    <div className={cn("fixed inset-0 z-[100]", activeRect && "pointer-events-none")} aria-live="polite">
      {activeRect ? (
        <>
          {/* SVG mask : découpe réellement la cible, rayon et dimensions recalculés ; clics hors cible bloqués. */}
          <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
            <defs>
              <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={vw} height={vh}>
                <rect x={0} y={0} width={vw} height={vh} fill="white" />
                <rect x={spotLeft} y={spotTop} width={spotWidth} height={spotHeight} rx={spotRadius} ry={spotRadius} fill="black" />
              </mask>
            </defs>
            <rect x={0} y={0} width={vw} height={vh} fill="black" fillOpacity="0.55" mask={`url(#${maskId})`} />
          </svg>
          {/* 4 zones transparentes ; la zone ciblée reste entièrement libre et au-dessus. */}
          <button type="button" aria-label="Fermer le tutoriel" className={dim} style={{ top: 0, left: 0, right: 0, height: spotTop }} onClick={close} />
          <button
            type="button"
            aria-label="Fermer le tutoriel"
            className={dim}
            style={{ top: spotTop, left: 0, width: spotLeft, height: spotHeight }}
            onClick={close}
          />
          <button
            type="button"
            aria-label="Fermer le tutoriel"
            className={dim}
            style={{
              top: spotTop,
              left: spotLeft + spotWidth,
              width: Math.max(0, vw - spotLeft - spotWidth),
              height: spotHeight,
            }}
            onClick={close}
          />
          <button
            type="button"
            aria-label="Fermer le tutoriel"
            className={dim}
            style={{ top: spotTop + spotHeight, left: 0, right: 0, bottom: 0 }}
            onClick={close}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute transition-all duration-200"
            style={{
              top: spotTop,
              left: spotLeft,
              width: spotWidth,
              height: spotHeight,
              borderRadius: spotRadius,
              // Contour lumineux discret ; aucun voile n'est posé sur la cible.
              boxShadow: "0 0 0 3px hsl(160 84% 45% / 0.9), 0 0 18px hsl(160 84% 45% / 0.5)",
            }}
          />
        </>
      ) : (
        <button
          type="button"
          aria-label="Fermer le tutoriel"
          className="pointer-events-auto absolute inset-0 cursor-default bg-black/55"
          onClick={close}
        />
      )}

      {/* Bulle d'explication ancrée + flèche vers l'élément concerné. */}
      <div
        ref={bubbleRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Étape ${stepIndex + 1} sur ${total}`}
        className="pointer-events-auto fixed z-[102] overflow-y-auto rounded-2xl border border-primary/25 bg-card p-4 text-foreground shadow-2xl"
        style={{
          top: layout.top,
          left: layout.left,
          width: bubbleWidth,
          maxHeight: layout.maxHeight,
        }}
      >
        {activeRect && layout.arrowSide && (
          <span
            aria-hidden
            className="absolute size-3 rotate-45 border-primary/25 bg-card"
            style={{
              left: layout.arrowX - 6,
              ...(layout.arrowSide === "top"
                ? { top: -5, borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 0, borderBottomWidth: 0 }
                : { bottom: -5, borderBottomWidth: 1, borderRightWidth: 1, borderTopWidth: 0, borderLeftWidth: 0 }),
            }}
          />
        )}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
              Étape {stepIndex + 1} sur {total}
            </p>
            <h3 className="mt-0.5 font-display text-lg font-bold leading-snug">{phase.title ?? currentStep.title}</h3>
          </div>
          <button
            type="button"
            onClick={() => endGuide(false)}
            aria-label="Fermer le tutoriel"
            className="rounded-md p-1.5 hover:bg-secondary"
          >
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{phase.body ?? currentStep.body}</p>
      </div>

      {/* Barre de progression « Tutoriel guidé » : précédent / suivant / flèche. */}
      <div
        className={cn(
          "pointer-events-auto fixed inset-x-3 z-[103] flex justify-center",
          barAtTop ? "top-16 bottom-auto lg:top-6 lg:bottom-auto" : "bottom-20 lg:bottom-6",
        )}
      >
        <div className="flex w-full max-w-xl items-center gap-2 rounded-2xl border border-primary/25 bg-card/95 p-2.5 shadow-2xl backdrop-blur sm:gap-3 sm:p-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <GraduationCap className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-primary">Tutoriel guidé</p>
            <p className="truncate text-[11px] text-muted-foreground">
              Étape {stepIndex + 1} sur {total} · {phase.title ?? currentStep.title}
            </p>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={prevStep}
            disabled={stepIndex === 0}
            aria-label="Étape précédente"
            className="size-8 shrink-0"
          >
            <ChevronLeft />
          </Button>
          <Button type="button" size="sm" onClick={nextStep} className="shrink-0">
            {last ? "Terminer" : "Suivant →"}
          </Button>
          <button
            type="button"
            onClick={() => endGuide(false)}
            className="hidden shrink-0 text-xs text-muted-foreground hover:underline sm:block"
          >
            Quitter
          </button>
        </div>
      </div>
    </div>
  );
}
