"use client";
import { BookOpen, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GUIDES } from "./guides";
import { useGuide } from "./guide-provider";

export function GuideTutorials() {
  const { progress, startGuide, resumeGuide } = useGuide();
  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="mb-4 flex items-center gap-2">
        <BookOpen className="size-5 text-primary" />
        <h2 className="font-display text-lg font-bold">Tutoriel interactif</h2>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        Recommencez ou reprenez le tutoriel à tout moment. Vos données, documents et réglages restent intacts.
      </p>
      <ul className="space-y-2">
        {GUIDES.map((g) => {
          const done = progress?.completedAt?.includes(g.id);
          const started = progress?.startedAt?.includes(g.id);
          const canResume = Boolean(!done && started && progress?.lastGuide === g.id && (progress?.lastStep ?? 0) > 0);
          return (
            <li key={g.id} className="flex flex-col gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold">{g.title}</p>
                <p className="text-xs text-muted-foreground">
                  {done
                    ? "Terminé"
                    : canResume
                      ? `En pause à l'étape ${(progress?.lastStep ?? 0) + 1}/${g.steps.length}`
                      : started
                        ? "En cours"
                        : g.description}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canResume && (
                  <Button type="button" size="sm" onClick={() => resumeGuide(g.id)}>
                    <Play className="size-3.5" /> Reprendre le tutoriel
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant={done || canResume ? "outline" : "default"}
                  onClick={() => void startGuide(g.id, 0)}
                >
                  <RotateCcw className="size-3.5" /> {done || started ? "Recommencer le tutoriel" : "Démarrer"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
