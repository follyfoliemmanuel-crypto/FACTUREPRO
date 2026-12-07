import type { Metadata } from "next";
import { BookOpen, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { GuideTutorials } from "@/components/guide/guide-tutorials";

export const metadata: Metadata = { title: "Aide & assistance" };

export default function AidePage() {
  return (
    <div className="container max-w-[900px] space-y-5 py-5 lg:py-8">
      <PageHeader
        title="Aide & assistance"
        description="Des guides pas à pas pour apprendre à utiliser FACTURE PRO, même sans expérience."
      />
      <div className="rounded-xl border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <BookOpen className="size-4" />
          </span>
          <div className="space-y-2 text-sm">
            <p className="font-semibold">Guidage interactif</p>
            <p className="text-muted-foreground">
              Utilisez le bouton d’aide (icône <span className="inline-flex align-middle"><Sparkles className="size-3.5" /></span>) en bas
              à droite pour lancer un guide. L’assistant met en évidence les boutons et vous explique quoi faire.
            </p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>“Découverte du tableau de bord” : repérer les zones clés.</li>
              <li>Vous pouvez mettre en pause et reprendre plus tard (progression enregistrée).</li>
            </ul>
          </div>
        </div>
      </div>
      <GuideTutorials />
      <div className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
        <p className="font-semibold text-foreground">Assistant IA</p>
        <p className="mt-1">
          Pour poser des questions sur vos données (encaissements, factures impayées, etc.), utilisez la page{" "}
          <span className="font-medium text-foreground">Assistant IA</span> dans le menu.
        </p>
      </div>
    </div>
  );
}
