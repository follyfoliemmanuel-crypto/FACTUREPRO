import { timingSafeEqual } from "node:crypto";
import { pool } from "@/db";

/**
 * Tâche planifiée quotidienne (Vercel Cron, voir vercel.json).
 * Supprime uniquement les enregistrements d'authentification expirés :
 * sessions, vérifications et compteurs de limitation anciens.
 * Protégée par CRON_SECRET (Vercel envoie « Authorization: Bearer <CRON_SECRET> »).
 */
export const dynamic = "force-dynamic";

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });

  const sessions = await pool.query(`delete from auth."session" where expires_at < now()`);
  const verifications = await pool.query(`delete from auth.verification where expires_at < now()`);
  const rateLimits = await pool.query(
    `delete from auth.rate_limit where last_request < (extract(epoch from now()) * 1000 - 86400000)`,
  );

  return Response.json({
    sessions: sessions.rowCount ?? 0,
    verifications: verifications.rowCount ?? 0,
    rateLimits: rateLimits.rowCount ?? 0,
  });
}
