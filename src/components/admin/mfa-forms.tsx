"use client";
import * as React from "react";
import { useFormStatus } from "react-dom";
import { QrCode, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { beginMfaSetup, verifyMfaCode, type MfaSetup, type VerifyState } from "@/app/admin/securite/actions";

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" loading={pending}>
      {children}
    </Button>
  );
}

export function CodeForm({ autoFocus = true }: { autoFocus?: boolean }) {
  const [state, action] = React.useActionState<VerifyState, FormData>(verifyMfaCode, {});
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="code" className="text-sm font-semibold">
        Code à 6 chiffres
      </label>
      <Input
        id="code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        placeholder="123 456"
        autoFocus={autoFocus}
        className="h-14 text-center font-mono text-2xl tracking-[0.4em]"
        required
      />
      {state.error && <p role="alert" className="text-sm font-medium text-destructive">{state.error}</p>}
      <Submit>
        <ShieldCheck /> Vérifier
      </Submit>
    </form>
  );
}

export function MfaSetupFlow() {
  const [setup, setSetup] = React.useState<MfaSetup | null>(null);
  const [loading, setLoading] = React.useState(false);

  if (!setup?.qrDataUrl) {
    return (
      <div className="space-y-3">
        {setup?.error && <p role="alert" className="text-sm text-destructive">{setup.error}</p>}
        <Button
          size="lg"
          className="w-full"
          loading={loading}
          onClick={async () => {
            setLoading(true);
            setSetup(await beginMfaSetup());
            setLoading(false);
          }}
        >
          <QrCode /> Afficher mon QR code
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Ouvrez Google Authenticator sur votre téléphone.</li>
        <li>Touchez « + » puis « Scanner un code QR ».</li>
        <li>Saisissez le code à 6 chiffres affiché.</li>
      </ol>
      <div className="flex justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={setup.qrDataUrl} alt="QR code à scanner avec Google Authenticator" width={240} height={240} className="rounded-lg border bg-white p-2" />
      </div>
      <details className="rounded-lg bg-secondary p-3 text-sm">
        <summary className="cursor-pointer font-semibold">Impossible de scanner ? Saisir la clé</summary>
        <p className="mt-2 select-all break-all font-mono text-xs">{setup.secret}</p>
      </details>
      <CodeForm autoFocus={false} />
    </div>
  );
}
