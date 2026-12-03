import { timingSafeEqual } from "node:crypto";
import { destroyAsset } from "@/lib/cloudinary/server";
import { dbJson, dbRows } from "@/lib/db/server";

/**
 * Tâche planifiée quotidienne (Vercel Cron, voir vercel.json) :
 *  1. purge des journaux de connexion selon la durée de conservation configurée,
 *     et des sessions / jetons Better Auth expirés ;
 *  2. reprise des suppressions Cloudinary en échec (fichiers déjà retirés et
 *     non référencés uniquement, 20 au maximum par passage : jamais en masse).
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

  const purge = await dbJson<Record<string, unknown>>({ userId: null }, "app.purge_security_logs");
  const authPurge = await dbJson<Record<string, unknown>>({ userId: null }, "app.purge_auth_tables");

  let deleted = 0;
  let failed = 0;
  const pending = await dbRows<{ public_id: string; delivery_type: "upload" | "authenticated" }>(
    { userId: null }, "app.media_pending_deletions", [20],
  );
  for (const f of pending) {
    try {
      if (await destroyAsset(f.public_id, f.delivery_type)) {
        await dbJson({ userId: null }, "app.media_mark_deleted", [f.public_id]);
        deleted++;
      } else failed++;
    } catch {
      failed++;
    }
  }
  return Response.json({ purge, auth: authPurge, media: { deleted, failed } });
}
