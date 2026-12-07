"use client";
import * as React from "react";
import { useFormStatus } from "react-dom";
import { QrCode, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { beginMfaSetup, verifyMfaCode, type MfaSetup, type VerifyState } from "@/app/admin/securite/actions";

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" loading={pending}>
      {children}
    </Button>
  );
}

export function CodeForm({ autoFocus = true, next = "/admin" }: { autoFocus?: boolean; next?: string }) {
  const [state, action] = React.useActionState<VerifyState, FormData>(verifyMfaCode, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="next" value={next} />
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

export function MfaSetupFlow({ needsPassword }: { needsPassword: boolean }) {
  const [setup, start] = React.useActionState<MfaSetup, FormData>(beginMfaSetup, {});

  if (!setup.qrDataUrl) {
    return (
      <form action={start} className="space-y-3">
        {needsPassword && (
          <div className="space-y-1">
            <label htmlFor="password" className="text-sm font-semibold">
              Votre mot de passe
            </label>
            <PasswordInput id="password" name="password" autoComplete="current-password" required />
          </div>
        )}
        {setup.error && <p role="alert" className="text-sm text-destructive">{setup.error}</p>}
        <Submit>
          <QrCode /> Afficher mon QR code
        </Submit>
      </form>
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
