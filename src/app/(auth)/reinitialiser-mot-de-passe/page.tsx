import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Nouveau mot de passe", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  const valid = !error && typeof token === "string" && /^[A-Za-z0-9._~-]{10,512}$/.test(token);
  return (
    <>
      <h1 className="mb-1 font-display text-2xl font-extrabold">Nouveau mot de passe</h1>
      {valid ? (
        <>
          <p className="mb-6 text-sm text-muted-foreground">Choisissez un mot de passe d&apos;au moins 10 caractères.</p>
          <ResetPasswordForm token={token} />
        </>
      ) : (
        <div className="mt-4 space-y-4">
          <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm">
            Ce lien est invalide ou a expiré (il est valable 15 minutes).
          </p>
          <Link href="/mot-de-passe-oublie" className="block text-center text-sm font-semibold text-primary hover:underline">
            Refaire une demande
          </Link>
        </div>
      )}
    </>
  );
}
