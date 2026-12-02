import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CodeForm } from "@/components/admin/mfa-forms";
import { ADMIN_MFA_COOKIE, requireAdminRole } from "@/lib/auth/guards";
import { dbJson } from "@/lib/db/server";

export default async function MfaVerifyPage() {
  const { user } = await requireAdminRole();
  const state = await dbJson<{ enrolled: boolean; session_valid: boolean }>(
    { userId: user.id, mfaToken: (await cookies()).get(ADMIN_MFA_COOKIE)?.value ?? null },
    "app.admin_mfa_state",
  );
  if (!state.enrolled) redirect("/admin/securite/configurer");
  if (state.session_valid) redirect("/admin");
  return (
    <>
      <h1 className="font-display text-xl font-extrabold">Vérification</h1>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">
        Ouvrez Google Authenticator et saisissez le code FACTURE PRO. Session valable 12 heures.
      </p>
      <CodeForm />
      <p className="mt-4 text-xs text-muted-foreground">
        Téléphone perdu ? Le propriétaire du projet peut réinitialiser votre 2FA depuis Neon (voir la documentation
        d&apos;administration).
      </p>
    </>
  );
}
