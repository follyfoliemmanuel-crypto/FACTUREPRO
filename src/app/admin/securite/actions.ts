"use server";
import QRCode from "qrcode";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_MFA_COOKIE, getCurrentUser } from "@/lib/auth/guards";
import { dbJson } from "@/lib/db/server";

export interface MfaSetup {
  error?: string;
  secret?: string;
  qrDataUrl?: string;
}

async function adminRoleCtx() {
  const current = await getCurrentUser();
  if (!current || current.access.role !== "admin" || current.access.account_status !== "active") return null;
  return { userId: current.user.id };
}

/** Génère (ou régénère tant qu'elle n'est pas confirmée) la clé TOTP et son QR code. */
export async function beginMfaSetup(): Promise<MfaSetup> {
  const ctx = await adminRoleCtx();
  if (!ctx) return { error: "Action non autorisée." };
  const r = await dbJson<{ ok: boolean; error?: string; secret?: string; otpauth_uri?: string }>(ctx, "app.admin_mfa_begin");
  if (!r.ok || !r.otpauth_uri) return { error: r.error ?? "Impossible de démarrer la configuration." };
  const qrDataUrl = await QRCode.toDataURL(r.otpauth_uri, { margin: 1, width: 240, errorCorrectionLevel: "M" });
  return { secret: r.secret, qrDataUrl };
}

export interface VerifyState {
  error?: string;
}

/** Vérifie le code à 6 chiffres puis pose le cookie de session 2FA (12 h). */
export async function verifyMfaCode(_: VerifyState, formData: FormData): Promise<VerifyState> {
  const ctx = await adminRoleCtx();
  if (!ctx) return { error: "Action non autorisée." };
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: "Saisissez les 6 chiffres affichés dans Google Authenticator." };
  const r = await dbJson<{ ok: boolean; error?: string; token?: string }>(ctx, "app.admin_mfa_verify", [code]);
  if (!r.ok || !r.token) return { error: r.error ?? "Code incorrect." };
  (await cookies()).set(ADMIN_MFA_COOKIE, r.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin",
    maxAge: 12 * 60 * 60,
  });
  redirect("/admin");
}
