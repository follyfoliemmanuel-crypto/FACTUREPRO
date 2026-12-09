"use client";
import * as React from "react";
import Link from "next/link";
import { CheckCircle2, KeyRound, ListChecks } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyCodeButton } from "@/components/subscription/copy-code-button";
import { cn } from "@/lib/utils";
import { activateWithCodeAction } from "./actions";

type AvailableCode = { id: string; code: string; createdAt: string; expiresAt: string | null };

type Props = {
  initial: {
    status: "none" | "active" | "expired";
    endsAt: string | null;
    pendingCount: number;
    availableCodes: AvailableCode[];
  };
};

const formatDay = (value: string | null) =>
  value ? new Date(value).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" }) : "";

export function ActivationClient({ initial }: Props) {
  const [status, setStatus] = React.useState(initial.status);
  const [endsAt, setEndsAt] = React.useState(initial.endsAt);
  const [availableCodes, setAvailableCodes] = React.useState<AvailableCode[]>(initial.availableCodes);
  const [code, setCode] = React.useState(initial.availableCodes[0]?.code ?? "");
  const [msg, setMsg] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = React.useState(false);

  async function redeem(targetCode: string, usedId?: string) {
    setPending(true);
    setMsg(null);
    const res = await activateWithCodeAction(targetCode);
    if (res.ok) {
      setMsg({ ok: true, text: res.message || "Compte activé avec succès." });
      if (res.endsAt) {
        setEndsAt(res.endsAt);
        setStatus("active");
      }
      if (usedId) setAvailableCodes((prev) => prev.filter((c) => c.id !== usedId));
      setCode("");
    } else {
      setMsg({ ok: false, text: res.error || "Activation impossible." });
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
            <p className="font-medium text-success">Abonnement actif jusqu&apos;au {formatDay(endsAt)}.</p>
          )}
          {status === "expired" && endsAt && (
            <p className="font-medium text-warning">
              Abonnement expiré depuis le {formatDay(endsAt)}. Saisissez un code ou renouvelez par Mobile Money.
            </p>
          )}
          {status === "none" && (
            <p className="text-muted-foreground">
              Aucun abonnement actif. Saisissez un code d&apos;activation ou déclarez un paiement Flooz / TMoney.
            </p>
          )}
          {initial.pendingCount > 0 && (
            <p className="rounded-lg bg-secondary/70 px-3 py-2 text-xs text-foreground">
              Vous avez {initial.pendingCount} demande{initial.pendingCount > 1 ? "s" : ""} de paiement en cours de validation par
              l&apos;administration.
            </p>
          )}
        </CardContent>
      </Card>

      {availableCodes.length > 0 && (
        <Card className="border-primary/30 bg-primary/[0.03]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="size-4 text-primary" /> Mes codes d&apos;activation
            </CardTitle>
            <CardDescription>
              Un code vous a été attribué. Il est visible uniquement dans votre compte : copiez-le ou activez-le directement.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {availableCodes.map((c) => (
              <div key={c.id} className="rounded-xl border bg-card p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-warning">
                    En attente d&apos;activation
                  </span>
                  <span className="text-xs text-muted-foreground">Généré le {formatDay(c.createdAt)}</span>
                </div>
                <p className="mt-2 select-all break-all font-mono text-lg font-extrabold tracking-wider sm:text-xl">{c.code}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {c.expiresAt ? `Valable jusqu'au ${formatDay(c.expiresAt)}.` : "Sans date d'expiration : 30 jours après activation."}
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start">
                  <CopyCodeButton code={c.code} label="Copier le code" />
                  <Button type="button" size="sm" disabled={pending} onClick={() => void redeem(c.code, c.id)}>
                    {pending ? "Activation…" : "Activer maintenant"}
                  </Button>
                </div>
              </div>
            ))}
            <div className="rounded-lg border border-border/70 bg-card/60 p-3 text-xs text-muted-foreground">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <ListChecks className="size-3.5 text-primary" /> Comment activer
              </p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                <li>Copiez le code ci-dessus.</li>
                <li>Collez-le dans le champ « Activer avec un code ».</li>
                <li>Cliquez sur « Activer mon compte » : les 30 jours sont ajoutés immédiatement.</li>
              </ol>
            </div>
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
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="FP-XXXX-XXXX-XXXX"
              className="min-w-0 font-mono text-base"
              autoCapitalize="characters"
              autoComplete="one-time-code"
              spellCheck={false}
              required
            />
            <Button type="submit" disabled={pending} className="shrink-0">
              {pending ? "Vérification…" : "Activer mon compte"}
            </Button>
          </form>
          {msg && (
            <p
              role="status"
              className={cn(
                "mt-3 flex items-start gap-2 text-sm",
                msg.ok ? "text-success" : "text-destructive",
              )}
            >
              {msg.ok && <CheckCircle2 className="mt-0.5 size-4 shrink-0" />}
              {msg.text}
            </p>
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
