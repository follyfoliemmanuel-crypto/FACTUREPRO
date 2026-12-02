"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";

export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

/**
 * Bouton + fenêtre de confirmation pour toute action sensible.
 * - motif optionnel ou obligatoire,
 * - sélection du nombre de mois si demandé,
 * - bouton désactivé pendant l'envoi (anti double clic côté interface ;
 *   la base garantit de toute façon l'idempotence).
 */
export function ConfirmAction({
  trigger,
  triggerVariant = "outline",
  triggerSize = "sm",
  title,
  description,
  confirmLabel,
  destructive,
  reason,
  monthsChoice,
  run,
  successMessage,
}: {
  trigger: React.ReactNode;
  triggerVariant?: ButtonProps["variant"];
  triggerSize?: ButtonProps["size"];
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  reason?: "required" | "optional";
  monthsChoice?: boolean;
  run: (input: { reason: string; months: number }) => Promise<ActionResult>;
  successMessage: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [text, setText] = React.useState("");
  const [months, setMonths] = React.useState(1);
  const [error, setError] = React.useState<string | null>(null);
  const toast = useToast();
  const router = useRouter();

  const submit = async () => {
    if (busy) return;
    if (reason === "required" && !text.trim()) {
      setError("Le motif est obligatoire.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await run({ reason: text.trim(), months });
      if (!res.ok) {
        setError(res.error ?? "L'opération a échoué.");
        return;
      }
      toast({ kind: "success", title: res.message ?? successMessage });
      setOpen(false);
      setText("");
      router.refresh();
    } catch {
      setError("Erreur réseau ou session expirée. Rechargez la page.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button type="button" variant={triggerVariant} size={triggerSize} onClick={() => setOpen(true)}>
        {trigger}
      </Button>
      <AlertDialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>{description}</div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          {monthsChoice && (
            <Field label="Durée" htmlFor="confirm-months">
              <select
                id="confirm-months"
                value={months}
                onChange={(e) => setMonths(Number(e.target.value))}
                className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base sm:text-sm"
              >
                {[1, 2, 3, 6, 12].map((m) => (
                  <option key={m} value={m}>
                    {m} mois ({m * 30} jours)
                  </option>
                ))}
              </select>
            </Field>
          )}
          {reason && (
            <Field label={reason === "required" ? "Motif" : "Motif (facultatif)"} htmlFor="confirm-reason">
              <Textarea id="confirm-reason" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} rows={3} />
            </Field>
          )}
          {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Annuler</AlertDialogCancel>
            <Button variant={destructive ? "destructive" : "default"} loading={busy} onClick={submit}>
              {confirmLabel}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
