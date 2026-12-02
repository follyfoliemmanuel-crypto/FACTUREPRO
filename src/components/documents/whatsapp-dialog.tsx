"use client";
import * as React from "react";
import { Download, ExternalLink, MessageCircle, Share2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initialPhone: string;
  initialMessage: string;
  canShare: boolean;
  onDownload: () => Promise<void>;
  onShare: () => Promise<void>;
  busy: boolean;
}

/**
 * Envoi WhatsApp honnête : 1) obtenir le PDF, 2) ouvrir WhatsApp avec le message,
 * 3) joindre le PDF soi-même. Aucun envoi automatique n'est simulé.
 */
export function WhatsAppDialog({ open, onOpenChange, initialPhone, initialMessage, canShare, onDownload, onShare, busy }: Props) {
  const [phone, setPhone] = React.useState(initialPhone);
  const [message, setMessage] = React.useState(initialMessage);
  const [pdfDone, setPdfDone] = React.useState(false);

  // Réinitialisation à chaque ouverture (ajustement pendant le rendu, sans effet).
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPhone(initialPhone);
      setMessage(initialMessage);
      setPdfDone(false);
    }
  }

  const link = buildWhatsAppLink(phone, message);

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <MessageCircle className="size-5 text-[#1f8f4e]" /> Envoyer sur WhatsApp
          </AlertDialogTitle>
          <AlertDialogDescription>
            WhatsApp ne permet pas de joindre un fichier automatiquement depuis un lien. Suivez ces 3 étapes :
          </AlertDialogDescription>
        </AlertDialogHeader>

        <ol className="space-y-4">
          <li className="flex gap-3">
            <Step n={1} done={pdfDone} />
            <div className="flex-1 space-y-2">
              <p className="text-sm font-semibold">Récupérez le PDF</p>
              <div className="flex flex-wrap gap-2">
                {canShare && (
                  <Button
                    type="button"
                    size="sm"
                    loading={busy}
                    onClick={async () => {
                      await onShare();
                      setPdfDone(true);
                    }}
                  >
                    <Share2 /> Partager le PDF
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant={canShare ? "outline" : "default"}
                  loading={busy && !canShare}
                  onClick={async () => {
                    await onDownload();
                    setPdfDone(true);
                  }}
                >
                  <Download /> Télécharger le PDF
                </Button>
              </div>
              {canShare && (
                <p className="text-xs text-muted-foreground">
                  « Partager » permet de choisir WhatsApp et le contact directement depuis votre téléphone.
                </p>
              )}
            </div>
          </li>

          <li className="flex gap-3">
            <Step n={2} />
            <div className="flex-1 space-y-3">
              <p className="text-sm font-semibold">Ouvrez WhatsApp avec le message préparé</p>
              <Field
                label="Numéro du client"
                htmlFor="wa-phone"
                optional
                error={!link.ok ? link.error : undefined}
                hint="Vide : vous choisirez le contact dans WhatsApp."
              >
                <Input
                  id="wa-phone"
                  inputMode="tel"
                  placeholder="90 12 34 56"
                  value={phone}
                  invalid={!link.ok}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Field>
              <Field label="Message" htmlFor="wa-message">
                <Textarea id="wa-message" rows={7} value={message} maxLength={1500} onChange={(e) => setMessage(e.target.value)} />
              </Field>
              <a
                href={link.ok ? link.url : undefined}
                target="_blank"
                rel="noopener noreferrer"
                aria-disabled={!link.ok}
                className={cn(buttonVariants({ variant: "whatsapp" }), "w-full", !link.ok && "pointer-events-none opacity-50")}
              >
                <ExternalLink /> Ouvrir WhatsApp
              </a>
            </div>
          </li>

          <li className="flex gap-3">
            <Step n={3} />
            <p className="flex-1 text-sm">
              <span className="font-semibold">Joignez le PDF</span> dans la conversation (trombone 📎 → Document), puis
              envoyez.
            </p>
          </li>
        </ol>

        <AlertDialogFooter>
          <AlertDialogCancel>Fermer</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Step({ n, done }: { n: number; done?: boolean }) {
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold",
        done ? "bg-success text-success-foreground" : "bg-secondary text-foreground/70",
      )}
      aria-hidden
    >
      {done ? "✓" : n}
    </span>
  );
}
