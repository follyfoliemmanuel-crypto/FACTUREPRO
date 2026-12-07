"use client";
import * as React from "react";
import { Loader2, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { draftDocumentAction } from "@/app/(app)/assistant/actions";
import type { DocumentSuggestion } from "@/lib/ai/types";
import type { DocumentType } from "@/lib/documents/types";

/**
 * Proposition assistée de lignes de devis / facture.
 * L'IA remplit un brouillon ; RIEN n'est enregistré ni envoyé avant que
 * l'utilisateur vérifie puis clique sur « Enregistrer ».
 */
export function AiDraftPanel({ type, onApply }: { type: DocumentType; onApply: (s: DocumentSuggestion) => void }) {
  const [open, setOpen] = React.useState(false);
  const [prompt, setPrompt] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const toast = useToast();

  async function suggest() {
    if (pending || prompt.trim().length < 5) return;
    setPending(true);
    setError(null);
    try {
      const res = await draftDocumentAction({ prompt, type });
      if (!res.ok || !res.suggestion) {
        setError(res.message ?? "Proposition impossible.");
        return;
      }
      onApply(res.suggestion);
      setPrompt("");
      toast({
        kind: "success",
        title: "Brouillon proposé",
        description: "Vérifiez les lignes et les prix, puis enregistrez vous-même.",
      });
    } catch {
      setError("Connexion perdue. Rien n'a été modifié.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/[0.04] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="size-4 text-primary" /> Rédiger avec l&apos;IA
        </p>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Masquer" : "Décrire mon besoin"}
        </Button>
      </div>

      {open && (
        <div className="mt-2 space-y-2">
          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            maxLength={1500}
            placeholder="Ex. Prépare un devis pour 500 cartes de visite à 15 000 FCFA, livraison offerte."
            aria-label="Décrivez le devis ou la facture à préparer"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={suggest} loading={pending} disabled={prompt.trim().length < 5}>
              <Wand2 /> Proposer les lignes
            </Button>
            <span className="text-[11px] text-muted-foreground">
              L&apos;IA ne remplit que le brouillon : aucun enregistrement, aucun envoi, aucun paiement.
            </span>
          </div>
          {pending && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
              <Loader2 className="size-3.5 animate-spin" /> Préparation de la proposition…
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
