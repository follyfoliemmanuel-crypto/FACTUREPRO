import "server-only";
import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import { buildPublicId, checkUpload, deliveryUrl, INCOMING_LIMIT, KIND_RULES, type MediaKind, type Variant } from "./rules";

/**
 * SDK Cloudinary, CÔTÉ SERVEUR UNIQUEMENT ("server-only").
 * CLOUDINARY_API_SECRET n'est jamais exposé au navigateur : aucun préfixe NEXT_PUBLIC_.
 */
let configured = false;
function sdk() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new CloudinaryError("Cloudinary n'est pas configuré (variables CLOUDINARY_* manquantes).");
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: CLOUDINARY_CLOUD_NAME,
      api_key: CLOUDINARY_API_KEY,
      api_secret: CLOUDINARY_API_SECRET,
      secure: true,
    });
    configured = true;
  }
  return cloudinary;
}

export class CloudinaryError extends Error {}

export function cloudName(): string {
  const name = process.env.CLOUDINARY_CLOUD_NAME;
  if (!name) throw new CloudinaryError("CLOUDINARY_CLOUD_NAME manquant.");
  return name;
}

export function mediaUrl(publicId: string, version: number | null, variant: Variant): string {
  return deliveryUrl(cloudName(), publicId, version, variant);
}

export interface UploadedAsset {
  publicId: string;
  secureUrl: string;
  format: "png" | "jpg" | "webp" | "pdf";
  bytes: number;
  width: number | null;
  height: number | null;
  version: number;
}

/**
 * Envoi d'un fichier pour l'utilisateur CONNECTÉ (userId vient de la session
 * serveur, jamais du navigateur). Le contenu réel est vérifié avant l'envoi,
 * puis Cloudinary revérifie le format (allowed_formats).
 */
export async function uploadForUser(userId: string, kind: MediaKind, file: File): Promise<UploadedAsset | { error: string }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(kind, file.name, file.type, bytes);
  if (!check.ok) return { error: check.error };

  const rules = KIND_RULES[kind];
  const { publicId, folder } = buildPublicId(userId, kind, crypto.randomUUID().replace(/-/g, ""));
  const limit = INCOMING_LIMIT[kind];

  const result = await new Promise<UploadApiResponse>((resolve, reject) => {
    const stream = sdk().uploader.upload_stream(
      {
        public_id: publicId,
        asset_folder: folder,
        resource_type: "image",
        type: rules.delivery,
        overwrite: false,
        unique_filename: false,
        use_filename: false,
        allowed_formats: [...rules.formats],
        // Un seul original stocké, déjà limité en dimensions (pas de copies multiples).
        transformation: check.format === "pdf" ? undefined : [{ width: limit, height: limit, crop: "limit" }],
        tags: [`facture-pro`, `kind:${kind}`],
      },
      (err, res) => (err || !res ? reject(err ?? new Error("Envoi Cloudinary sans réponse")) : resolve(res)),
    );
    stream.end(Buffer.from(bytes));
  });

  return {
    publicId: result.public_id,
    secureUrl: result.secure_url,
    format: (result.format === "jpeg" ? "jpg" : result.format) as UploadedAsset["format"],
    bytes: result.bytes,
    width: result.width ?? null,
    height: result.height ?? null,
    version: result.version,
  };
}

/** Suppression d'UN fichier précis (jamais de suppression en masse). */
export async function destroyAsset(publicId: string, delivery: "upload" | "authenticated"): Promise<boolean> {
  const res = await sdk().uploader.destroy(publicId, { resource_type: "image", type: delivery, invalidate: true });
  return res?.result === "ok" || res?.result === "not found";
}

/** URL de téléchargement signée et limitée dans le temps (fichiers privés). */
export function privateDownloadUrl(publicId: string, format: string, ttlSeconds = 60): string {
  return sdk().utils.private_download_url(publicId, format, {
    resource_type: "image",
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + ttlSeconds,
  });
}
