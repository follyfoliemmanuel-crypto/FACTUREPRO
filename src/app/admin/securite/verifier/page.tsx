import { redirect } from "next/navigation";
import { CodeForm } from "@/components/admin/mfa-forms";
import { requireAdminRole } from "@/lib/auth/session";
import { adminMfaStep } from "@/lib/auth/mfa-rules";

export default async function MfaVerifyPage({ searchParams }: { searchParams: Promise<{ active?: string }> }) {
  const { user } = await requireAdminRole();
  const step = adminMfaStep(user);
  if (step === "configurer") redirect("/admin/securite/configurer");
  if (step === "ok") redirect("/admin");
  const { active } = await searchParams;
  return (
    <>
      <h1 className="font-display text-xl font-extrabold">Vérification</h1>
      {active === "1" && (
        <p role="status" className="mt-2 rounded-lg bg-success/10 p-3 text-sm">
          Double authentification activée. Saisissez maintenant le code suivant pour ouvrir l&apos;administration.
        </p>
      )}
      <p className="mb-5 mt-1 text-sm text-muted-foreground">
        Ouvrez Google Authenticator et saisissez le code FACTURE PRO. Vérification valable 12 heures sur cet appareil.
      </p>
      <CodeForm next="/admin" />
      <p className="mt-4 text-xs text-muted-foreground">
        Téléphone perdu ? Le propriétaire du projet peut réinitialiser votre 2FA avec{" "}
        <code>npm run admin -- reset-2fa votre@email</code> (voir le README).
      </p>
    </>
  );
}
