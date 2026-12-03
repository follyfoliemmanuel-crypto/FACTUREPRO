import "server-only";
import { headers } from "next/headers";
import { dbJson } from "@/lib/db/server";
import { clientIp, parseUserAgent, type UaInfo } from "./request-info";

/**
 * Journalisation des événements d'authentification, CÔTÉ SERVEUR.
 * Les connexions par mot de passe passent toutes par les actions serveur de
 * FACTURE PRO ; les connexions Google sont enregistrées à la première requête
 * de la nouvelle session (app.ensure_user_session). Jamais de mot de passe, de code ni de jeton.
 */
export interface RequestContext extends UaInfo {
  ip: string | null;
  userAgent: string | null;
}

export async function requestContext(): Promise<RequestContext> {
  const h = await headers();
  const userAgent = h.get("user-agent")?.slice(0, 400) ?? null;
  return { ip: clientIp(h), userAgent, ...parseUserAgent(userAgent) };
}

type EventType =
  | "login_success" | "login_failure" | "logout" | "signup" | "signup_failure"
  | "password_reset_completed";

export async function recordAuthEvent(args: {
  type: EventType;
  result: "success" | "failure" | "blocked" | "info";
  reason?: "invalid_password" | "rate_limited" | "locked" | "provider_error" | "validation" | "email_taken" | "invalid_token";
  method: "password" | "oauth" | "system";
  email: string | null;
  sessionRef?: string | null;
  details?: Record<string, string | number | boolean>;
  req: RequestContext;
}): Promise<{ locked: boolean }> {
  try {
    return await dbJson<{ locked: boolean }>({ userId: null }, "app.auth_record", [
      args.type, args.result, args.reason ?? null, args.method, args.email,
      args.req.ip, args.req.userAgent, args.req.browser, args.req.os, args.req.device,
      args.sessionRef ?? null, JSON.stringify(args.details ?? {}),
    ]);
  } catch (e) {
    // La journalisation ne doit jamais empêcher un utilisateur légitime de se connecter.
    console.error("[auth-log] enregistrement impossible", e);
    return { locked: false };
  }
}

export async function checkLoginAllowed(email: string, req: RequestContext) {
  try {
    return await dbJson<{ allowed: boolean; delay_ms?: number; retry_after_seconds?: number }>(
      { userId: null }, "app.auth_check", [email, req.ip],
    );
  } catch (e) {
    console.error("[auth-log] contrôle indisponible", e);
    return { allowed: true, delay_ms: 0 };
  }
}

export async function registerResetRequest(email: string, req: RequestContext) {
  try {
    return await dbJson<{ allowed: boolean }>({ userId: null }, "app.auth_reset_request", [
      email, req.ip, req.userAgent, req.browser, req.os, req.device,
    ]);
  } catch (e) {
    console.error("[auth-log] limitation réinitialisation indisponible", e);
    return { allowed: false };
  }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, Math.min(Math.max(ms, 0), 8000)));
