"use client";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GUIDES } from "./guides";
import { useGuide } from "./guide-provider";

export function GuideTutorials() {
  const { progress, startGuide } = useGuide();
  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="mb-4 flex items-center gap-2">
        <BookOpen className="size-5 text-primary" />
        <h2 className="font-display text-lg font-bold">Guide et tutoriels</h2>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">Relancez un guide à tout moment. Votre progression est enregistrée.</p>
      <ul className="space-y-2">
        {GUIDES.map((g) => {
          const done = progress?.completedAt?.includes(g.id);
          const started = progress?.startedAt?.includes(g.id);
          return (
            <li key={g.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold">{g.title}</p>
                <p className="text-xs text-muted-foreground">{done ? "Terminé" : started ? "En cours / reprendre" : g.description}</p>
              </div>
              <Button type="button" size="sm" variant={done ? "outline" : "default"} onClick={() => void startGuide(g.id)}>
                {done ? "Revoir" : started ? "Reprendre" : "Démarrer"}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
