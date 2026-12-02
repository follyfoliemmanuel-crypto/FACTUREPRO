import { adminActionContext } from "@/lib/auth/guards";
import { privateDownloadUrl } from "@/lib/cloudinary/server";
import { dbJson, DbError } from "@/lib/db/server";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", pdf: "application/pdf" };

/**
 * Diffuse une preuve de paiement (Cloudinary « authenticated ») aux seuls
 * administrateurs avec 2FA. La base revérifie rôle + 2FA. L'URL signée (valable
 * 60 s) est utilisée côté serveur et n'est jamais transmise au navigateur.
 */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  if (!UUID.test(params.id)) return new Response("Introuvable", { status: 404 });
  const c = await adminActionContext();
  if ("error" in c) return new Response("Introuvable", { status: 404 });

  let file: { public_id: string; format: string; delivery_type: string } | null;
  try {
    file = await dbJson(c.ctx, "app.admin_payment_proof_file", [params.id]);
  } catch (e) {
    if (e instanceof DbError) return new Response("Accès refusé", { status: 403 });
    throw e;
  }
  if (!file) return new Response("Aucune preuve", { status: 404 });

  const upstream = await fetch(privateDownloadUrl(file.public_id, file.format, 60), { cache: "no-store" });
  if (!upstream.ok || !upstream.body) return new Response("Fichier indisponible", { status: 502 });

  return new Response(upstream.body, {
    headers: {
      "Content-Type": MIME[file.format] ?? "application/octet-stream",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
