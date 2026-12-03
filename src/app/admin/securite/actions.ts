"use server";
import QRCode from "qrcode";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { pool } from "@/db";
import { auth } from "@/lib/auth/auth";
import { getCurrentUser } from "@/lib/auth/guards";
import { hasPassword, verifyTotpAndMark } from "@/lib/auth/mfa";
import { normalizeTotpCode } from "@/lib/auth/mfa-rules";
import { dbJson } from "@/lib/db/server";
import { recordAuthEvent, requestContext } from "@/lib/security/auth-log";
import { authErrorInfo, sessionRef } from "@/lib/security/request-info";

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
 * l'application (réinitialisation : propriétaire du projet, npm run admin).
 */
export async function beginMfaSetup(_: MfaSetup, formData: FormData): Promise<MfaSetup> {
  const current = await getCurrentUser();
  if (!current || current.access.role !== "admin" || current.access.account_status !== "active") {
    return { error: "Action non autorisée." };
  }
  if (current.user.twoFactorEnabled) return { error: "La double authentification est déjà active." };
  // Better Auth exige le mot de passe des comptes qui en ont un (pas des comptes Google seuls).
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
 * Code à 6 chiffres. Trois situations :
 *  - connexion par mot de passe d'un admin (pas encore de session) ;
 *  - admin déjà connecté (ex. Google) qui confirme sa session pour /admin ;
 *  - confirmation de l'enrôlement (la session est alors renouvelée par Better Auth).
 */
export async function verifyMfaCode(_: VerifyState, formData: FormData): Promise<VerifyState> {
  const code = normalizeTotpCode(formData.get("code"));
  if (!code) return { error: "Saisissez les 6 chiffres affichés dans Google Authenticator." };
  const next = safeNext(formData.get("next"));

  const before = await getCurrentUser();
  if (before && (before.access.role !== "admin" || before.access.account_status !== "active")) {
    return { error: "Action non autorisée." };
  }
  const enrolling = Boolean(before && !before.user.twoFactorEnabled);

  const r = await verifyTotpAndMark(code);
  if (!r.ok) {
    if (r.expired && !before) redirect("/connexion?next=/admin");
    return { error: r.error };
  }

  if (enrolling && before) {
    await dbJson(before.ctx, "app.admin_mfa_enrolled").catch((e) => console.error("[2fa] journal", e));
  }
  if (!before) {
    // Fin de la connexion e-mail + mot de passe + code.
    const { rows } = await pool.query<{ email: string }>(`select email from auth."user" where id = $1`, [r.userId]);
    await recordAuthEvent({ type: "login_success", result: "success", method: "password",
      email: rows[0]?.email ?? null, req: await requestContext(), sessionRef: await sessionRef(r.sessionId),
      details: { second_factor: "totp" } });
  }
  if (!r.sessionId) redirect("/admin/securite/verifier?active=1");
  redirect(next);
}
