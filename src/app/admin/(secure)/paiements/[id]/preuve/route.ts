/**
 * Les justificatifs d'abonnement ne sont plus stockés (V1 Cloudinary).
 * Cette route reste en 404 explicite plutôt que d'exposer un fichier inexistant.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  return new Response("Introuvable", { status: 404 });
}
