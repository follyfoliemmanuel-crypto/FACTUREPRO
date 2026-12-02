import "server-only";
import { destroyAsset, mediaUrl, uploadForUser, type UploadedAsset } from "@/lib/cloudinary/server";
import type { MediaKind } from "@/lib/cloudinary/rules";
import { dbJson, type DbContext } from "@/lib/db/server";

/**
 * Orchestration Cloudinary <-> Neon avec garanties :
 *  - la référence en base n'est modifiée QU'APRÈS un envoi réussi ;
 *  - si l'enregistrement en base échoue, le nouveau fichier est supprimé et
 *    l'ancien logo reste en place ;
 *  - l'ancien fichier n'est supprimé qu'après la mise à jour de la référence, et
 *    seulement s'il n'est plus utilisé (contrôle SQL). En cas d'échec Cloudinary,
 *    la tâche planifiée réessaie plus tard.
 */
export interface LogoRef {
  publicId: string;
  version: number | null;
  pdfUrl: string;
  displayUrl: string;
}

export function logoRef(publicId: string, version: number | null): LogoRef {
  return {
    publicId,
    version,
    pdfUrl: mediaUrl(publicId, version, "logoPdf"),
    displayUrl: mediaUrl(publicId, version, "logoDisplay"),
  };
}

type RegisterResult = { ok: boolean; error?: string; media_id?: string; to_delete?: string[] };

export async function storeMedia(ctx: DbContext, kind: MediaKind, file: File) {
  if (!ctx.userId) return { ok: false as const, error: "Session expirée." };
  let up: UploadedAsset | { error: string };
  try {
    up = await uploadForUser(ctx.userId, kind, file);
  } catch (e) {
    console.error("[media] envoi Cloudinary", e);
    return { ok: false as const, error: "L'envoi a échoué. Vérifiez votre connexion et réessayez." };
  }
  if ("error" in up) return { ok: false as const, error: up.error };

  let reg: RegisterResult;
  try {
    reg = await dbJson<RegisterResult>(ctx, "app.media_register", [
      kind, up.publicId, up.secureUrl, up.format, up.bytes, up.width, up.height, up.version,
    ]);
  } catch (e) {
    reg = { ok: false, error: "Enregistrement impossible." };
    console.error("[media] enregistrement", e);
  }
  if (!reg.ok) {
    // Annulation : le nouveau fichier est retiré, l'ancien logo reste intact.
    await destroyAsset(up.publicId, kind === "payment_proof" ? "authenticated" : "upload").catch(() => undefined);
    return { ok: false as const, error: reg.error ?? "Enregistrement impossible." };
  }
  for (const old of reg.to_delete ?? []) await cleanup(ctx, old, "upload");
  return { ok: true as const, mediaId: reg.media_id!, asset: up };
}

export async function removeMedia(ctx: DbContext, kind: MediaKind, mediaId?: string) {
  const r = await dbJson<{ ok: boolean; error?: string; to_delete?: string }>(ctx, "app.media_remove", [kind, mediaId ?? null]);
  if (!r.ok || !r.to_delete) return { ok: false as const, error: r.error ?? "Suppression impossible." };
  await cleanup(ctx, r.to_delete, kind === "payment_proof" ? "authenticated" : "upload");
  return { ok: true as const };
}

/** Supprime un fichier déjà retiré en base ; en cas d'échec, il reste « à supprimer » (reprise planifiée). */
export async function cleanup(ctx: DbContext, publicId: string, delivery: "upload" | "authenticated") {
  try {
    if (await destroyAsset(publicId, delivery)) {
      await dbJson(ctx, "app.media_mark_deleted", [publicId]);
    }
  } catch (e) {
    console.error("[media] suppression différée", publicId, e);
  }
}
