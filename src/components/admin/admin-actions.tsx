"use client";
import * as React from "react";
import { Check, Copy, KeyRound, Mail, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ConfirmAction } from "./confirm-action";
import {
  approvePaymentAction,
  assignCodeToUserAction,
  createCodesAction,
  endSubscriptionAction,
  grantMonthAction,
  rejectPaymentAction,
  revokeCodeAction,
  sendCodeByEmailAction,
  sendCodeInAppAction,
  sendCodeWhatsAppAction,
  setUserStatusAction,
} from "@/app/admin/(secure)/actions";
import { SUBSCRIPTION_PRICE_LABEL } from "@/lib/subscription";

export function PaymentActions({ id, label }: { id: string; label: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ConfirmAction
        trigger="Valider"
        triggerVariant="default"
        title="Valider ce paiement ?"
        description={<>Vérifiez d&apos;abord la réception de {SUBSCRIPTION_PRICE_LABEL} ({label}). L&apos;abonnement sera prolongé de 30 jours.</>}
        confirmLabel="Valider le paiement"
        run={() => approvePaymentAction(id)}
        successMessage="Paiement validé"
      />
      <ConfirmAction
        trigger="Refuser"
        title="Refuser ce paiement ?"
        description="Le client verra le motif sur sa page Abonnement."
        confirmLabel="Refuser"
        destructive
        reason="required"
        run={({ reason }) => rejectPaymentAction(id, reason)}
        successMessage="Paiement refusé"
      />
    </div>
  );
}

export function UserActions({
  id,
  email,
  status,
  subscribed,
  isAdmin,
}: {
  id: string;
  email: string;
  status: "active" | "disabled";
  subscribed: boolean;
  isAdmin: boolean;
}) {
  if (isAdmin) return <span className="text-xs text-muted-foreground">Géré par le propriétaire</span>;
  return (
    <div className="flex flex-wrap gap-2">
      <ConfirmAction
        trigger="+1 mois"
        title={`Ajouter 1 mois à ${email} ?`}
        description="À utiliser pour un paiement reçu hors application. L'action est journalisée."
        confirmLabel="Ajouter 1 mois"
        run={() => grantMonthAction(id)}
        successMessage="Abonnement prolongé"
      />
      {subscribed && (
        <ConfirmAction
          trigger="Arrêter"
          title={`Arrêter l'abonnement de ${email} ?`}
          description="L'accès aux documents est coupé immédiatement."
          confirmLabel="Arrêter l'abonnement"
          destructive
          run={() => endSubscriptionAction(id)}
          successMessage="Abonnement arrêté"
        />
      )}
      {status === "active" ? (
        <ConfirmAction
          trigger="Désactiver"
          title={`Désactiver ${email} ?`}
          description="Le compte est déconnecté partout et ne peut plus accéder à l'application."
          confirmLabel="Désactiver le compte"
          destructive
          run={() => setUserStatusAction(id, "disabled")}
          successMessage="Compte désactivé"
        />
      ) : (
        <ConfirmAction
          trigger="Réactiver"
          title={`Réactiver ${email} ?`}
          description="Le compte retrouve l'accès à l'application."
          confirmLabel="Réactiver"
          run={() => setUserStatusAction(id, "active")}
          successMessage="Compte réactivé"
        />
      )}
    </div>
  );
}

export function RevokeCodeButton({ id, hint }: { id: string; hint: string }) {
  return (
    <ConfirmAction
      trigger="Révoquer"
      title={`Révoquer le code …${hint} ?`}
      description="Il ne pourra plus être utilisé."
      confirmLabel="Révoquer"
      destructive
      run={() => revokeCodeAction(id)}
      successMessage="Code révoqué"
    />
  );
}

export function AssignCodeUserButton({ id, users }: { id: string; users: { id: string; email: string; name?: string | null }[] }) {
  const [userId, setUserId] = React.useState("");
  const [msg, setMsg] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  async function run() {
    setBusy(true);
    setMsg(null);
    const r = await assignCodeToUserAction(id, userId);
    setMsg(r.ok ? (r.message ?? "Assigné") : (r.error ?? "Erreur"));
    setBusy(false);
  }
  return (
    <div className="flex min-w-[220px] flex-col gap-1">
      <select value={userId} onChange={(e) => setUserId(e.target.value)} className="h-8 rounded-md border bg-background px-2 text-xs">
        <option value="">Assigner à…</option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>{u.email}</option>
        ))}
      </select>
      <Button type="button" size="sm" variant="outline" disabled={!userId || busy} onClick={() => void run()}>
        Associer
      </Button>
      {msg && <p className="text-[11px] text-muted-foreground">{msg}</p>}
    </div>
  );
}

export function SendCodeInAppButton({ id }: { id: string }) {
  return (
    <ConfirmAction
      trigger="Notifier (app)"
      title="Envoyer une notification in-app ?"
      description="Le client recevra une notification dans son espace FACTURE PRO avec un lien vers l'activation."
      confirmLabel="Envoyer"
      run={() => sendCodeInAppAction(id)}
      successMessage="Notification envoyée"
    />
  );
}

export function SendCodeEmailButton({ id, email }: { id: string; email: string }) {
  return (
    <ConfirmAction
      trigger={<span className="inline-flex items-center gap-1"><Mail className="size-3.5" /> E-mail</span>}
      title={`Envoyer le code par e-mail à ${email} ?`}
      description="Un e-mail contenant le code d'activation sera envoyé via Resend (si configuré) et le client sera notifié dans l'app."
      confirmLabel="Envoyer par e-mail"
      run={() => sendCodeByEmailAction(id)}
      successMessage="Code envoyé par e-mail"
    />
  );
}

export function SendCodeWhatsAppButton({ id }: { id: string }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleClick() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await sendCodeWhatsAppAction(id);
    setBusy(false);
    if (!res.ok || !res.whatsappUrl) {
      setError(res.error ?? "Impossible de préparer le lien WhatsApp.");
      return;
    }
    window.open(res.whatsappUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="flex flex-col gap-1">
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void handleClick()}>
        <MessageCircle className="size-3.5" /> {busy ? "Préparation…" : "WhatsApp"}
      </Button>
      {error && <p className="text-[11px] text-destructive">{error}</p>}
    </div>
  );
}

export function CodeGenerator({ users = [] }: { users?: { id: string; email: string; name?: string | null }[] }) {
  const [count, setCount] = React.useState("5");
  const [note, setNote] = React.useState("");
  const [assignedToUserId, setAssignedToUserId] = React.useState("");
  const [expiresInDays, setExpiresInDays] = React.useState("");
  const [codes, setCodes] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await createCodesAction(
        Number(count),
        note,
        assignedToUserId || undefined,
        expiresInDays ? Number(expiresInDays) : undefined,
      );
      if (!r.ok || !r.codes) setError(r.error ?? "Génération impossible.");
      else {
        setCodes(r.codes);
        setCopied(false);
      }
    } catch {
      setError("Session expirée ou connexion perdue : rechargez la page.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={generate} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[120px_1fr_auto] sm:items-end">
          <Field label="Nombre" htmlFor="count">
            <Input id="count" type="number" min={1} max={50} value={count} onChange={(e) => setCount(e.target.value)} />
          </Field>
          <Field label="Note interne" htmlFor="note" optional>
            <Input id="note" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. paiement Flooz" />
          </Field>
          <Button type="submit" loading={busy}>
            <KeyRound /> Générer
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Assigner à un utilisateur" htmlFor="assignedToUserId" optional>
            <select id="assignedToUserId" value={assignedToUserId} onChange={(e) => setAssignedToUserId(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
              <option value="">Aucun (code libre)</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.email}</option>
              ))}
            </select>
          </Field>
          <Field label="Durée de validité (jours)" htmlFor="expiresInDays" optional hint="Vide = pas d'expiration.">
            <Input id="expiresInDays" type="number" min={1} max={365} value={expiresInDays} onChange={(e) => setExpiresInDays(e.target.value)} />
          </Field>
        </div>
      </form>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {codes.length > 0 && (
        <div className="space-y-2 rounded-xl border border-accent bg-accent/10 p-4">
          <p className="text-sm font-semibold">
            Copiez ces codes maintenant : ils ne seront plus jamais affichés (seule leur empreinte est conservée).
          </p>
          <pre className="select-all whitespace-pre-wrap rounded-lg bg-card p-3 font-mono text-sm">{codes.join("\n")}</pre>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await navigator.clipboard.writeText(codes.join("\n"));
              setCopied(true);
            }}
          >
            {copied ? <Check /> : <Copy />} {copied ? "Copiés" : "Copier"}
          </Button>
        </div>
      )}
    </div>
  );
}