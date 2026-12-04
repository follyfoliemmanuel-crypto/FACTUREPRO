import type { Metadata } from "next";
import { SignUpForm } from "@/components/auth/auth-forms";
import { googleEnabled } from "@/lib/auth/auth";

export const metadata: Metadata = { title: "Créer un compte" };
export const dynamic = "force-dynamic";

export default function SignUpPage() {
  return (
    <>
      <h1 className="mb-1 font-display text-2xl font-extrabold">Créer un compte</h1>
      <p className="mb-6 text-sm text-muted-foreground">Devis et factures en FCFA, envoyés sur WhatsApp.</p>
      <SignUpForm google={googleEnabled()} />
    </>
  );
}
