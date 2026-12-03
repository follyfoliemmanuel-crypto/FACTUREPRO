import "server-only";
import { headers } from "next/headers";
import { pool } from "@/db";
import { auth } from "./auth";
import { authErrorInfo } from "@/lib/security/request-info";

export type TotpResult =
  | { ok: true; sessionId: string | null; userId: string }
  | { ok: false; error: string; expired?: boolean };

/**
 * Vérifie un code Google Authenticator avec Better Auth, puis marque la session
 * correspondante comme « 2FA vérifiée » (mfa_verified_at), valeur relue par
 * requireAdmin() ET par la base (app.require_admin).
 *
 * Deux cas gérés par Better Auth :
 *  - connexion e-mail + mot de passe d'un compte 2FA : aucune session encore,
 *    Better Auth s'appuie sur son cookie de défi et crée la session ;
 *  - session déjà ouverte (ex. connexion Google) : re-vérification.
 * Lors de la toute première confirmation (enrôlement), Better Auth remplace la
 * session : sessionId vaut alors null et un nouveau code sera demandé.
 */
export async function verifyTotpAndMark(code: string): Promise<TotpResult> {
  let res: { token?: string | null; user?: { id?: string } };
  try {
    res = (await auth.api.verifyTOTP({ body: { code, trustDevice: false }, headers: await headers() })) as typeof res;
  } catch (e) {
    const { code: c, status } = authErrorInfo(e);
    if (/LOCKED|TOO_MANY/i.test(c) || status === 429) {
      return { ok: false, error: "Trop de codes incorrects. Patientez 15 minutes puis réessayez." };
    }
    if (/TWO_FACTOR_COOKIE|NOT_ENABLED/i.test(c)) {
      return { ok: false, expired: true, error: "Étape de connexion expirée : reconnectez-vous." };
    }
    return { ok: false, error: "Code incorrect. Vérifiez l'heure de votre téléphone et réessayez." };
  }
  const userId = res.user?.id;
  if (!userId || !res.token) return { ok: false, error: "Vérification impossible. Réessayez." };
  const { rows } = await pool.query<{ id: string }>(
    `update auth.session set mfa_verified_at = now()
       where token = $1 and user_id = $2 and expires_at > now()
     returning id`,
    [res.token, userId],
  );
  return { ok: true, sessionId: rows[0]?.id ?? null, userId };
}

/** Le compte possède-t-il un mot de passe (compte « credential » de Better Auth) ? */
export async function hasPassword(userId: string): Promise<boolean> {
  const { rows } = await pool.query(
    `select 1 from auth.account where user_id = $1 and provider_id = 'credential' and password is not null limit 1`,
    [userId],
  );
  return rows.length > 0;
}
