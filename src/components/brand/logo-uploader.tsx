"use client";
import * as React from "react";
import { ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/toast";
import { LOGO_ACCEPTED, LogoError, analyzeUploadedLogo, validateLogoFile } from "@/lib/brand/browser";
import { removeLogoAction, uploadLogoAction } from "@/app/(compte)/media-actions";
import { proposeFromAnalysis } from "@/lib/brand/settings";
import { useWorkspace } from "@/lib/workspace/workspace-context";
import { cn } from "@/lib/utils";

/**
 * Import / remplacement du logo :
 *  1. envoi sécurisé vers Cloudinary (action serveur, contrôle du contenu réel) ;
 *  2. référence enregistrée dans Neon (l'ancien logo n'est supprimé qu'ensuite) ;
 *  3. analyse des couleurs sur l'image servie par Cloudinary ;
 *  4. les 3 designs sont PROPOSÉS, sans écraser le design actif ni les couleurs personnalisées.
 */
export function LogoUploader({ onAnalyzed, className }: { onAnalyzed?: () => void; className?: string }) {
  const { company, setCompany, setPendingProposal } = useWorkspace();
  const toast = useToast();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [loading, setLoading] = React.useState(false);
  const [confirmRemove, setConfirmRemove] = React.useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setLoading(true);
    try {
      validateLogoFile(file);
      const fd = new FormData();
      fd.append("file", file);
      const res = await uploadLogoAction(fd);
      if (!res.ok || !res.logo) throw new LogoError(res.error ?? "L'envoi du logo a échoué.");
      setCompany({ ...company, logoUrl: res.logo.pdfUrl, logoThumbUrl: res.logo.displayUrl });
      const { analysis } = await analyzeUploadedLogo(res.logo.pdfUrl, file);
      setPendingProposal(proposeFromAnalysis(analysis, 0));
      const logo = { analysis };
      if (!logo.analysis || logo.analysis.colors.length === 0) {
        toast({
          kind: "info",
          title: "Logo importé",
          description: "Couleurs non détectables : des couleurs par défaut sont proposées. Vous pouvez les personnaliser.",
        });
      } else {
        toast({ kind: "success", title: "Logo analysé", description: `${logo.analysis.colors.length} couleur(s) détectée(s). Choisissez votre design.` });
      }
      onAnalyzed?.();
    } catch (e) {
      toast({ kind: "error", title: "Logo refusé", description: e instanceof LogoError ? e.message : "Fichier illisible." });
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className={cn("flex items-center gap-4", className)}>
      <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-[repeating-conic-gradient(hsl(var(--muted))_0%_25%,transparent_0%_50%)] bg-[length:14px_14px]">
        {company.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={company.logoThumbUrl ?? company.logoUrl} alt="Logo de l'entreprise" loading="lazy" className="max-h-full max-w-full object-contain p-1.5" />
        ) : (
          <ImagePlus className="size-7 text-muted-foreground" aria-hidden />
        )}
      </div>
      <div className="flex flex-col gap-2">
        <input
          ref={inputRef}
          type="file"
          accept={LOGO_ACCEPTED.join(",")}
          className="sr-only"
          id="logo-input"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <Button type="button" size="sm" loading={loading} onClick={() => inputRef.current?.click()}>
          {company.logoUrl ? <RefreshCw /> : <ImagePlus />}
          {company.logoUrl ? "Remplacer le logo" : "Importer mon logo"}
        </Button>
        {company.logoUrl && (
          <Button type="button" size="sm" variant="ghost" className="text-muted-foreground" onClick={() => setConfirmRemove(true)}>
            <Trash2 /> Retirer
          </Button>
        )}
        <p className="text-xs text-muted-foreground">PNG, JPG ou WebP · 2 Mo max</p>
      </div>

      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Retirer le logo ?</AlertDialogTitle>
            <AlertDialogDescription>
              Il n&apos;apparaîtra plus sur vos documents. Vos couleurs actuelles sont conservées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              destructive
              onClick={async () => {
                const r = await removeLogoAction();
                if (!r.ok) {
                  toast({ kind: "error", title: "Suppression impossible", description: r.error });
                  return;
                }
                setCompany({ ...company, logoUrl: null, logoThumbUrl: null });
                setPendingProposal(null);
                toast({ kind: "success", title: "Logo retiré" });
              }}
            >
              Retirer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
