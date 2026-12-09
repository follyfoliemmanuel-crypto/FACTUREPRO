"use client";
import * as React from "react";
import Link from "next/link";
import { Check, Copy, KeyRound } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { activateWithCodeAction } from "./actions";

type AvailableCode = { id: string; code: string; expiresAt: string | null };

type Props = {
  initial: {
    status: "none" | "active" | "expired";
    endsAt: string | null;
    pendingCount: number;
    availableCodes: AvailableCode[];
  };
};

export function ActivationClient({ initial }: Props) {
  const [status, setStatus] = React.useState(initial.status);
  const [endsAt, setEndsAt] = React.useState(initial.endsAt);
  const [availableCodes, setAvailableCodes] = React.useState<AvailableCode[]>(initial.availableCodes);
  const [code, setCode] = React.useState(initial.availableCodes[0]?.code ?? "");
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [msg, setMsg] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = React.useState(false);

  async function redeem(targetCode: string, usedId?: string) {
    setPending(true);
    setMsg(null);
    const res = await activateWithCodeAction(targetCode);
    if (res.ok) {
      setMsg({ ok: true, text: res.message || "Compte activé." });
      if (res.endsAt) {
        setEndsAt(res.endsAt);
        setStatus("active");
      }
      if (usedId) setAvailableCodes((prev) => prev.filter((c) => c.id !== usedId));
      setCode("");
    } else {
      setMsg({ ok: false, text: res.error || "Erreur." });
    }
    setPending(false);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const matched = availableCodes.find((c) => c.code === code.trim().toUpperCase());
    await redeem(code, matched?.id);
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Statut de votre compte</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {status === "active" && endsAt && (
            <p className="font-medium text-emerald-700">Abonnement actif jusqu’au {new Date(endsAt).toLocaleDateString("fr-FR")}.</p>
          )}
          {status === "expired" && endsAt && (
            <p className="font-medium text-amber-700">
              Abonnement expiré depuis le {new Date(endsAt).toLocaleDateString("fr-FR")}. Saisissez un code ou renouvelez par Mobile Money.
            </p>
          )}
          {status === "none" && (
            <p className="text-muted-foreground">Aucun abonnement actif. Saisissez un code d’activation ou déclarez un paiement Flooz / TMoney.</p>
          )}
          {initial.pendingCount > 0 && (
            <p className="rounded-lg bg-secondary/70 px-3 py-2 text-xs text-foreground">
              Vous avez {initial.pendingCount} demande{initial.pendingCount > 1 ? "s" : ""} de paiement en cours de validation par l&apos;administration.
            </p>
          )}
        </CardContent>
      </Card>

      {availableCodes.length > 0 && (
        <Card className="border-primary/30 bg-primary/[0.03]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="size-4 text-primary" /> Code disponible pour votre compte
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {availableCodes.map((c) => (
              <div key={c.id} className="flex flex-col gap-3 rounded-lg border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-mono text-base font-bold tracking-wider">{c.code}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.expiresAt ? `Valable jusqu’au ${new Date(c.expiresAt).toLocaleDateString("fr-FR")}` : "Prêt à être activé (30 jours)"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await navigator.clipboard.writeText(c.code);
                      setCopiedId(c.id);
                      setCode(c.code);
                    }}
                  >
                    {copiedId === c.id ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copiedId === c.id ? "Copié" : "Copier"}
                  </Button>
                  <Button type="button" size="sm" disabled={pending} onClick={() => void redeem(c.code, c.id)}>
                    {pending ? "Activation…" : "Activer maintenant"}
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Activer avec un code</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="FP-XXXX-XXXX-XXXX"
              className="font-mono"
              required
            />
            <Button type="submit" disabled={pending}>
              {pending ? "Vérification…" : "Activer mon compte"}
            </Button>
          </form>
          {msg && (
            <p className={`mt-3 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
            <span>Pas encore de code ? Payez 2 000 FCFA par Flooz ou TMoney.</span>
            <Link href="/abonnement" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              Demander une activation
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
