import "server-only";
import { pool } from "@/db";

/** Session ouverte (auth.session), jamais le jeton : il reste dans le cookie. */
export interface ActiveSession {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
  mfaVerifiedAt: Date | null;
}

/** Sessions non expirées d'un compte, les plus récentes d'abord. */
export async function listUserSessions(userId: string): Promise<ActiveSession[]> {
  const { rows } = await pool.query<{
    id: string;
    created_at: Date;
    expires_at: Date;
    ip_address: string | null;
    user_agent: string | null;
    mfa_verified_at: Date | null;
  }>(
    `select id, created_at, expires_at, ip_address, user_agent, mfa_verified_at
       from auth.session
      where user_id = $1 and expires_at > now()
      order by created_at desc`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    expiresAt: r.expires_at,
    ipAddress: r.ip_address,
    userAgent: r.user_agent,
    mfaVerifiedAt: r.mfa_verified_at,
  }));
}

/** Libellé lisible d'un User-Agent (sans dépendance). */
export function deviceLabel(ua: string | null): string {
  if (!ua) return "Appareil inconnu";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Navigateur";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad|iPod/.test(ua)
        ? "iOS"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : null;
  return os ? `${browser} · ${os}` : browser;
}
