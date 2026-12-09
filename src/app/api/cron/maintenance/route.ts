import { timingSafeEqual } from "node:crypto";
import { pool } from "@/db";
import { createUserNotification } from "@/lib/data/notifications";

/**
 * Tâche planifiée quotidienne (Vercel Cron, voir vercel.json).
 * 1. Supprime les enregistrements d'authentification expirés (sessions, vérifications, rate_limit).
 * 2. Notifie les utilisateurs dont l'abonnement expire dans les 3 prochains jours.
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

  const expiring = await pool.query<{ user_id: string; days_left: number }>(
    `select p.user_id,
            greatest(1, ceil(extract(epoch from (p.subscription_ends_at - now())) / 86400))::int as days_left
       from fp.profiles p
      where p.role = 'user'
        and p.status = 'active'
        and p.subscription_ends_at is not null
        and p.subscription_ends_at > now()
        and p.subscription_ends_at <= now() + interval '3 days'
        and not exists (
          select 1
            from fp.notifications n
           where n.scope = 'user'
             and n.user_id = p.user_id
             and n.type = 'subscription_expiring'
             and n.created_at > now() - interval '4 days'
        )`,
  );

  let notified = 0;
  for (const row of expiring.rows) {
    try {
      await createUserNotification({
        userId: row.user_id,
        type: "subscription_expiring",
        title: "Votre abonnement expire bientôt",
        body: `Il reste ${row.days_left} jour${row.days_left > 1 ? "s" : ""} avant l'expiration de votre abonnement. Pensez à le renouveler.`,
        href: "/abonnement",
        metadata: { daysLeft: row.days_left },
      });
      notified++;
    } catch {
      /* ne pas bloquer le cron sur une notification */
    }
  }

  return Response.json({
    sessions: sessions.rowCount ?? 0,
    verifications: verifications.rowCount ?? 0,
    rateLimits: rateLimits.rowCount ?? 0,
    expiringNotified: notified,
  });
}
