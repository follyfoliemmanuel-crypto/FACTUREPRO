import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MfaSetupFlow } from "@/components/admin/mfa-forms";
import { ADMIN_MFA_COOKIE, requireAdminRole } from "@/lib/auth/guards";
import { dbJson } from "@/lib/db/server";

export default async function MfaSetupPage() {
  const { user } = await requireAdminRole();
  const state = await dbJson<{ enrolled: boolean; session_valid: boolean }>(
    { userId: user.id, mfaToken: (await cookies()).get(ADMIN_MFA_COOKIE)?.value ?? null },
    "app.admin_mfa_state",
  );
  if (state.enrolled) redirect(state.session_valid ? "/admin" : "/admin/securite/verifier");
  return (
    <>
      <h1 className="font-display text-xl font-extrabold">Activez la double authentification</h1>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">
        Obligatoire pour l&apos;administration : en plus de votre mot de passe ou de Google, un code de l&apos;application
        Google Authenticator sera demandé.
      </p>
      <MfaSetupFlow />
    </>
  );
}
