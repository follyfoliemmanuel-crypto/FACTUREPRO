/**
 * Informations de requête pour la journalisation des connexions.
 * Module pur (testable) : reçoit des en-têtes, ne lit jamais le corps de la requête.
 *
 * IP : sur Vercel, l'en-tête x-forwarded-for est RÉÉCRIT par la plateforme (anti-
 * usurpation) ; il n'est donc utilisé que si l'application tourne sur Vercel
 * (VERCEL=1) ou si TRUST_PROXY_HEADERS=true est explicitement configuré derrière
 * un proxy de confiance. Sinon, l'IP n'est pas enregistrée (plutôt qu'une IP falsifiable).
 */
export interface HeaderReader {
  get(name: string): string | null;
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const IPV6 = /^[0-9a-f:]{2,39}$/i;

export function isValidIp(ip: string): boolean {
  return IPV4.test(ip) || (IPV6.test(ip) && ip.includes(":"));
}

export function clientIp(h: HeaderReader, env: Record<string, string | undefined> = process.env): string | null {
  const trusted = env.VERCEL === "1" || env.TRUST_PROXY_HEADERS === "true";
  if (!trusted) return null;
  const raw = h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "";
  const first = raw.split(",")[0]?.trim() ?? "";
  return isValidIp(first) ? first : null;
}

export interface UaInfo {
  browser: string;
  os: string;
  device: "mobile" | "tablet" | "desktop" | "bot" | "unknown";
}

/** Analyse légère du User-Agent (sans dépendance), suffisante pour la sécurité. */
export function parseUserAgent(ua: string | null | undefined): UaInfo {
  const s = (ua ?? "").slice(0, 400);
  if (!s) return { browser: "Inconnu", os: "Inconnu", device: "unknown" };
  if (/bot|crawler|spider|crawling|curl|wget|python-requests|httpclient|postman/i.test(s)) {
    return { browser: "Robot / script", os: "Inconnu", device: "bot" };
  }
  const browser =
    /SamsungBrowser/i.test(s) ? "Samsung Internet"
    : /OPR\/|Opera/i.test(s) ? "Opera"
    : /Edg\//i.test(s) ? "Edge"
    : /Firefox\/|FxiOS/i.test(s) ? "Firefox"
    : /CriOS|Chrome\//i.test(s) ? "Chrome"
    : /Safari\//i.test(s) ? "Safari"
    : "Autre";
  const os =
    /Android/i.test(s) ? "Android"
    : /iPhone|iPad|iPod/i.test(s) ? "iOS"
    : /Windows/i.test(s) ? "Windows"
    : /Mac OS X|Macintosh/i.test(s) ? "macOS"
    : /CrOS/i.test(s) ? "ChromeOS"
    : /Linux/i.test(s) ? "Linux"
    : "Autre";
  const device: UaInfo["device"] =
    /iPad|Tablet/i.test(s) || (/Android/i.test(s) && !/Mobile/i.test(s)) ? "tablet"
    : /Mobi|iPhone|iPod|Android/i.test(s) ? "mobile"
    : "desktop";
  return { browser, os, device };
}

/** Empreinte non réversible d'un identifiant de session (jamais le jeton lui-même). */
export async function sessionRef(sessionId: string | null | undefined): Promise<string | null> {
  if (!sessionId || typeof sessionId !== "string") return null;
  const data = new TextEncoder().encode(`facturepro:session:${sessionId}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

/** Classe une erreur Better Auth : identifiants refusés (comptés) ou incident technique (non compté). */
export function isCredentialError(err: { code?: unknown; status?: unknown; message?: unknown } | null | undefined): boolean {
  if (!err) return false;
  const text = `${String(err.code ?? "")} ${String(err.message ?? "")}`;
  if (/INVALID_EMAIL_OR_PASSWORD|INVALID_PASSWORD|USER_NOT_FOUND|CREDENTIAL|invalid email or password/i.test(text)) return true;
  const status = Number(err.status);
  return status === 401 || status === 403;
}

/** Extrait code / statut HTTP d'une erreur Better Auth (APIError) sans dépendre de sa classe. */
export function authErrorInfo(e: unknown): { code: string; status: number; message: string } {
  const err = (e ?? {}) as { statusCode?: unknown; status?: unknown; body?: { code?: unknown; message?: unknown }; message?: unknown };
  const status = typeof err.statusCode === "number" ? err.statusCode : Number(err.status) || 0;
  return {
    code: String(err.body?.code ?? ""),
    status,
    message: String(err.body?.message ?? err.message ?? ""),
  };
}
