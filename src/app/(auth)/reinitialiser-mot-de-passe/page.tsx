import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/password-reset-forms";

export const metadata: Metadata = { title: "Nouveau mot de passe", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const valid = typeof token === "string" && /^[A-Za-z0-9._~-]{10,512}$/.test(token);
  return (
    <>
      <h1 className="mb-1 font-display text-2xl font-extrabold">Nouveau mot de passe</h1>
      {valid ? (
        <>
          <p className="mb-6 text-sm text-muted-foreground">Choisissez un nouveau mot de passe pour votre compte.</p>
          <ResetPasswordForm token={token} />
        </>
      ) : (
        <p className="mt-4 text-sm">
          Ce lien est invalide ou a expiré.{" "}
          <Link href="/mot-de-passe-oublie" className="font-semibold text-primary hover:underline">
            Refaire une demande
          </Link>
        </p>
      )}
    </>
  );
}
