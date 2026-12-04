"use server";
import QRCode from "qrcode";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { authErrorInfo } from "@/lib/auth/errors";
import { hasPassword, verifyTotpAndMark } from "@/lib/auth/mfa";
import { normalizeTotpCode } from "@/lib/auth/mfa-rules";
import { getCurrent } from "@/lib/auth/session";
import { audit } from "@/lib/data/audit";

export interface MfaSetup {
  error?: string;
  secret?: string;
  qrDataUrl?: string;
}

function safeNext(raw: FormDataEntryValue | null, fallback = "/admin"): string {
  const v = typeof raw === "string" ? raw : "";
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : fallback;
}

/**
 * Génère la clé TOTP et son QR code (Better Auth). Réservé aux admins dont la
 * 2FA n'est PAS encore active : une 2FA active ne se remplace jamais depuis
 * l'application (réinitialisation : npm run admin -- reset-2fa).
 */
export async function beginMfaSetup(_: MfaSetup, formData: FormData): Promise<MfaSetup> {
  const current = await getCurrent();
  if (!current || current.profile.role !== "admin" || current.profile.status !== "active") {
    return { error: "Action non autorisée." };
  }
  if (current.user.twoFactorEnabled) return { error: "La double authentification est déjà active." };
  const password = String(formData.get("password") ?? "").slice(0, 256);
  if ((await hasPassword(current.user.id)) && !password) {
    return { error: "Saisissez votre mot de passe FACTURE PRO pour continuer." };
  }
  let totpURI: string | undefined;
  try {
    const r = (await auth.api.enableTwoFactor({
      body: password ? { password } : {},
      headers: await headers(),
    })) as { totpURI?: string };
    totpURI = r.totpURI;
  } catch (e) {
    const { code } = authErrorInfo(e);
    if (/PASSWORD/i.test(code)) return { error: "Mot de passe incorrect." };
    console.error("[2fa] activation impossible", code);
  }
  if (!totpURI?.startsWith("otpauth://")) return { error: "Impossible de démarrer la configuration. Réessayez." };
  const secret = new URL(totpURI).searchParams.get("secret") ?? undefined;
  const qrDataUrl = await QRCode.toDataURL(totpURI, { margin: 1, width: 240, errorCorrectionLevel: "M" });
  return { secret, qrDataUrl };
}

export interface VerifyState {
  error?: string;
}

/**
 * Code à 6 chiffres :
 *  - fin de connexion par mot de passe d'un admin (pas encore de session) ;
 *  - admin déjà connecté (ex. Google) qui confirme sa session pour /admin ;
 *  - confirmation de l'enrôlement (Better Auth renouvelle alors la session).
 */
export async function verifyMfaCode(_: VerifyState, formData: FormData): Promise<VerifyState> {
  const code = normalizeTotpCode(formData.get("code"));
  if (!code) return { error: "Saisissez les 6 chiffres affichés dans Google Authenticator." };
  const next = safeNext(formData.get("next"));

  const before = await getCurrent();
  if (before && (before.profile.role !== "admin" || before.profile.status !== "active")) {
    return { error: "Action non autorisée." };
  }
  const enrolling = Boolean(before && !before.user.twoFactorEnabled);

  const r = await verifyTotpAndMark(code);
  if (!r.ok) {
    if (r.expired && !before) redirect("/connexion?next=/admin");
    return { error: r.error };
  }
  await audit(r.userId, enrolling ? "admin.mfa_enrolled" : "admin.mfa_verified").catch(() => undefined);
  if (!r.sessionId) redirect("/admin/securite/verifier?active=1");
  redirect(next);
}
