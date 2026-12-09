"use client";
import * as React from "react";
import { HelpCircle, X, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGuide } from "./guide-provider";
import { GUIDES } from "./guides";

export function GuideFab() {
  const { startGuide, resumeGuide, progress } = useGuide();
  const [panelOpen, setPanelOpen] = React.useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setPanelOpen((v) => !v)}
        className={cn(
          "fixed bottom-20 right-4 z-[90] flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 lg:bottom-6",
        )}
        aria-label="Ouvrir l'assistant de guidage"
      >
        {panelOpen ? <X className="size-5" /> : <HelpCircle className="size-5" />}
      </button>

      {panelOpen && (
        <div className="fixed bottom-36 right-4 z-[90] max-h-[70dvh] w-[min(90vw,340px)] overflow-y-auto rounded-xl border bg-card p-4 shadow-xl lg:bottom-24">
          <div className="mb-3 flex items-center gap-2">
            <BookOpen className="size-4 text-primary" />
            <p className="font-display text-sm font-bold">Aide & guidage</p>
          </div>
          <p className="mb-3 text-xs text-muted-foreground">Choisissez un guide pour être accompagné étape par étape.</p>
          <ul className="space-y-2">
            {GUIDES.map((g) => {
              const done = progress?.completedAt?.includes(g.id);
              const started = progress?.startedAt?.includes(g.id);
              return (
                <li key={g.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (started && !done) resumeGuide(g.id);
                      else void startGuide(g.id);
                      setPanelOpen(false);
                    }}
                    className="w-full rounded-lg border px-3 py-2 text-left text-sm hover:bg-secondary"
                  >
                    <span className="font-medium">{g.title}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {done ? "Terminé" : started ? "En cours" : g.description}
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
    </>
  );
}
