import { redirect } from "next/navigation";
import { MfaSetupFlow } from "@/components/admin/mfa-forms";
import { requireAdminRole } from "@/lib/auth/session";
import { adminMfaStep } from "@/lib/auth/mfa-rules";
import { hasPassword } from "@/lib/auth/mfa";

export default async function MfaSetupPage() {
  const { user } = await requireAdminRole();
  const step = adminMfaStep(user);
  if (step !== "configurer") redirect(step === "ok" ? "/admin" : "/admin/securite/verifier");
  return (
    <>
      <h1 className="font-display text-xl font-extrabold">Activez la double authentification</h1>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">
        Obligatoire pour l&apos;administration : en plus de votre mot de passe ou de Google, un code de l&apos;application
        Google Authenticator sera demandé.
      </p>
      <MfaSetupFlow needsPassword={await hasPassword(user.id)} />
    </>
  );
}
