"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, passwordResetEnabled, readSessionUser } from "@/lib/auth/auth";
import { pool } from "@/db";
import {
  checkLoginAllowed,
  recordAuthEvent,
  registerResetRequest,
  requestContext,
  sleep,
} from "@/lib/security/auth-log";
import { authErrorInfo, isCredentialError, sessionRef } from "@/lib/security/request-info";

export interface AuthFormState {
  error?: string;
  message?: string;
}

// Messages NEUTRES : ils ne révèlent jamais si une adresse possède un compte.
const MSG_INVALID = "E-mail ou mot de passe incorrect.";
const MSG_LOCKED = "Trop de tentatives. Pour votre sécurité, réessayez dans quelques minutes.";
const MSG_RESET_SENT = "Si un compte existe pour cette adresse, un lien de réinitialisation vient d'être envoyé.";

/** N'autorise que des redirections internes (pas d'URL externe). */
function safeNext(raw: FormDataEntryValue | null, fallback = "/tableau-de-bord"): string {
  const v = typeof raw === "string" ? raw : "";
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : fallback;
}

function readCredentials(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const password = String(formData.get("password") ?? "");
  return { email, password };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Empreinte de la session créée (retrouvée par son jeton, qui n'est jamais journalisé). */
async function sessionRefFromToken(token: string | null | undefined): Promise<string | null> {
  if (!token) return null;
  const { rows } = await pool.query<{ id: string }>("select id from auth.session where token = $1", [token]);
  return sessionRef(rows[0]?.id);
}

export async function signInWithPassword(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const { email, password } = readCredentials(formData);
  if (!email || !password) return { error: "Saisissez votre e-mail et votre mot de passe." };
  if (!EMAIL_RE.test(email) || password.length > 256) return { error: MSG_INVALID };

  const req = await requestContext();
  // 1. Blocage temporaire / temporisation progressive, décidés côté serveur.
  const gate = await checkLoginAllowed(email, req);
  if (!gate.allowed) {
    await recordAuthEvent({ type: "login_failure", result: "blocked", reason: "locked", method: "password", email, req,
      details: { retry_after_seconds: gate.retry_after_seconds ?? 0 } });
    return { error: MSG_LOCKED };
  }
  if (gate.delay_ms) await sleep(gate.delay_ms);

  // 2. Tentative auprès de Better Auth (cookies posés par le plugin nextCookies).
  let result: { twoFactorRedirect?: boolean; token?: string | null };
  try {
    result = (await auth.api.signInEmail({ body: { email, password }, headers: await headers() })) as typeof result;
  } catch (e) {
    const info = authErrorInfo(e);
    const credential = isCredentialError(info);
    if (!credential) console.error("[auth] connexion impossible", info.status, info.code);
    // La base distingue « mot de passe incorrect » / « e-mail inexistant » (jamais affiché).
    const r = await recordAuthEvent({
      type: "login_failure", result: "failure", method: "password", email, req,
      reason: credential ? "invalid_password" : "provider_error",
    });
    if (!credential) return { error: "Service de connexion momentanément indisponible. Réessayez." };
    return { error: r.locked ? MSG_LOCKED : MSG_INVALID };
  }

  // 3. Compte protégé par la 2FA (administrateurs) : code Google Authenticator requis.
  if (result.twoFactorRedirect) {
    await recordAuthEvent({ type: "login_success", result: "info", method: "password", email, req,
      details: { step: "password_ok_2fa_pending" } });
    redirect(`/connexion/verification?next=${encodeURIComponent(safeNext(formData.get("next"), "/admin"))}`);
  }

  await recordAuthEvent({ type: "login_success", result: "success", method: "password", email, req,
    sessionRef: await sessionRefFromToken(result.token) });
  redirect(safeNext(formData.get("next")));
}

export async function signUpWithPassword(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const { email, password } = readCredentials(formData);
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  if (!name) return { error: "Indiquez votre nom ou celui de votre activité." };
  if (!EMAIL_RE.test(email)) return { error: "Adresse e-mail invalide." };
  if (password.length < 10) return { error: "Le mot de passe doit contenir au moins 10 caractères." };
  if (password.length > 128) return { error: "Mot de passe trop long." };

  const req = await requestContext();
  const gate = await checkLoginAllowed(email, req);
  if (!gate.allowed) return { error: MSG_LOCKED };

  try {
    await auth.api.signUpEmail({ body: { email, password, name }, headers: await headers() });
  } catch (e) {
    const info = authErrorInfo(e);
    const taken = /EXIST|TAKEN|DUPLICATE/i.test(info.code);
    if (!taken) console.error("[auth] inscription impossible", info.status, info.code);
    await recordAuthEvent({ type: "signup_failure", result: "failure", method: "password", email, req,
      reason: taken ? "email_taken" : "provider_error" });
    return { error: "Inscription impossible. Ce compte existe peut-être déjà : essayez de vous connecter." };
  }
  await recordAuthEvent({ type: "signup", result: "success", method: "password", email, req });
  redirect("/abonnement");
}

/** Déconnexion : supprime la session en base (et donc sa validation 2FA admin). */
export async function signOut() {
  const user = await readSessionUser();
  if (user) {
    await recordAuthEvent({ type: "logout", result: "info", method: "system",
      email: user.email, req: await requestContext(), sessionRef: await sessionRef(user.sessionId) });
  }
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  redirect("/connexion");
}

/** Mot de passe oublié : limité par e-mail et par IP, réponse toujours identique. */
export async function requestPasswordResetAction(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  if (!passwordResetEnabled()) {
    return { error: "La réinitialisation par e-mail n'est pas encore activée. Contactez le support FACTURE PRO." };
  }
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  if (!EMAIL_RE.test(email)) return { error: "Adresse e-mail invalide." };
  const req = await requestContext();
  const { allowed } = await registerResetRequest(email, req);
  if (allowed) {
    try {
      await auth.api.requestPasswordReset({
        body: { email, redirectTo: "/reinitialiser-mot-de-passe" },
        headers: await headers(),
      });
    } catch (e) {
      const info = authErrorInfo(e);
      console.error("[auth] demande de réinitialisation", info.status, info.code);
    }
  }
  // Même réponse que le compte existe ou non, et même si la limite est atteinte.
  return { message: MSG_RESET_SENT };
}

export async function resetPasswordAction(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (!/^[A-Za-z0-9._~-]{10,512}$/.test(token)) return { error: "Lien invalide ou expiré. Refaites une demande." };
  if (password.length < 10 || password.length > 128) return { error: "Le mot de passe doit contenir entre 10 et 128 caractères." };
  if (password !== confirm) return { error: "Les deux mots de passe ne correspondent pas." };
  const req = await requestContext();
  let ok = true;
  try {
    await auth.api.resetPassword({ body: { newPassword: password, token }, headers: await headers() });
  } catch {
    ok = false;
  }
  await recordAuthEvent({ type: "password_reset_completed", result: ok ? "success" : "failure",
    reason: ok ? undefined : "invalid_token", method: "password", email: null, req });
  if (!ok) return { error: "Lien invalide ou expiré (valable 15 minutes). Refaites une demande." };
  redirect("/connexion?reinitialise=1");
}
