"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, readSessionUser, requestPasswordReset, resetPassword } from "@/lib/auth/neon";
import { ADMIN_MFA_COOKIE } from "@/lib/auth/guards";
import { dbQuery } from "@/lib/db/server";
import {
  checkLoginAllowed,
  recordAuthEvent,
  registerResetRequest,
  requestContext,
  sleep,
} from "@/lib/security/auth-log";
import { isCredentialError, sessionRef } from "@/lib/security/request-info";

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

  // 2. Tentative auprès de Neon Auth.
  let result: Awaited<ReturnType<typeof auth.signIn.email>>;
  try {
    result = await auth.signIn.email({ email, password });
  } catch (e) {
    console.error("[auth] Neon Auth indisponible", e);
    await recordAuthEvent({ type: "login_failure", result: "failure", reason: "provider_error", method: "password", email, req });
    return { error: "Service de connexion momentanément indisponible. Réessayez." };
  }

  if (result.error) {
    const credential = isCredentialError(result.error as { code?: unknown; status?: unknown; message?: unknown });
    // La base distingue « mot de passe incorrect » / « e-mail inexistant » (jamais affiché).
    const r = await recordAuthEvent({
      type: "login_failure", result: "failure", method: "password", email, req,
      reason: credential ? "invalid_password" : "provider_error",
    });
    return { error: r.locked ? MSG_LOCKED : MSG_INVALID };
  }

  const data = result.data as { session?: { id?: unknown } } | null;
  const sid = typeof data?.session?.id === "string" ? data.session.id : null;
  await recordAuthEvent({ type: "login_success", result: "success", method: "password", email, req, sessionRef: await sessionRef(sid) });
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

  const { error } = await auth.signUp.email({ email, password, name });
  if (error) {
    const code = String((error as { code?: unknown }).code ?? "");
    await recordAuthEvent({ type: "signup_failure", result: "failure", method: "password", email, req,
      reason: /EXIST|TAKEN|DUPLICATE/i.test(code) ? "email_taken" : "provider_error" });
    return { error: "Inscription impossible. Ce compte existe peut-être déjà : essayez de vous connecter." };
  }
  await recordAuthEvent({ type: "signup", result: "success", method: "password", email, req });
  redirect("/abonnement");
}

/** Déconnexion complète : révoque aussi la session 2FA admin éventuelle. */
export async function signOut() {
  const cookieStore = await cookies();
  const user = await readSessionUser();
  const mfa = cookieStore.get(ADMIN_MFA_COOKIE)?.value;
  if (mfa && user) {
    await dbQuery({ userId: user.id, mfaToken: mfa }, "select app.admin_mfa_logout()").catch(() => undefined);
  }
  if (mfa) cookieStore.delete({ name: ADMIN_MFA_COOKIE, path: "/admin" });
  if (user) {
    await recordAuthEvent({ type: "logout", result: "info", method: "system",
      email: user.email, req: await requestContext(), sessionRef: await sessionRef(user.sessionId) });
  }
  await auth.signOut();
  redirect("/connexion");
}

async function appOrigin(): Promise<string> {
  const configured = process.env.APP_URL;
  if (configured && /^https?:\/\/[^\s/]+$/.test(configured)) return configured;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Mot de passe oublié : limité par e-mail et par IP, réponse toujours identique. */
export async function requestPasswordResetAction(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  if (!EMAIL_RE.test(email)) return { error: "Adresse e-mail invalide." };
  const req = await requestContext();
  const { allowed } = await registerResetRequest(email, req);
  if (allowed) {
    try {
      await requestPasswordReset(email, `${await appOrigin()}/reinitialiser-mot-de-passe`);
    } catch (e) {
      console.error("[auth] demande de réinitialisation", e);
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
  const ok = await resetPassword(token, password).catch(() => false);
  await recordAuthEvent({ type: "password_reset_completed", result: ok ? "success" : "failure",
    reason: ok ? undefined : "invalid_token", method: "password", email: null, req });
  if (!ok) return { error: "Lien invalide ou expiré (valable 15 minutes). Refaites une demande." };
  redirect("/connexion?reinitialise=1");
}
