"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { activateWithCodeAction } from "./actions";

type Props = {
  initial: { status: "none" | "active" | "expired"; endsAt: string | null };
};

export function ActivationClient({ initial }: Props) {
  const [status, setStatus] = React.useState(initial.status);
  const [endsAt, setEndsAt] = React.useState(initial.endsAt);
  const [code, setCode] = React.useState("");
  const [msg, setMsg] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setMsg(null);
    const res = await activateWithCodeAction(code);
    if (res.ok) {
      setMsg({ ok: true, text: res.message || "Compte activé." });
      if (res.endsAt) {
        setEndsAt(res.endsAt);
        setStatus("active");
      }
      setCode("");
    } else {
      setMsg({ ok: false, text: res.error || "Erreur." });
    }
    setPending(false);
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Statut de votre compte</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {status === "active" && endsAt && (
            <p className="text-emerald-700">Abonnement actif jusqu’au {new Date(endsAt).toLocaleDateString("fr-FR")}.</p>
          )}
          {status === "expired" && (
            <p className="text-amber-700">Abonnement expiré. Saisissez un code pour réactiver.</p>
          )}
          {status === "none" && (
            <p className="text-muted-foreground">Aucun abonnement actif. Saisissez un code d’activation.</p>
          )}
        </CardContent>
      </Card>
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
          <p className="mt-3 text-xs text-muted-foreground">
            Si vous avez reçu une notification, le code vous a été transmis par l’administration. Ne partagez jamais votre code.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
