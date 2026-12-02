/**
 * Règles Cloudinary PURES (sans SDK, sans secret) : dossiers, identifiants,
 * validation du contenu réel des fichiers et URLs optimisées.
 * Partagées par le serveur et les tests.
 */
export type MediaKind = "logo" | "photo" | "payment_proof";

export const ROOT_FOLDER = "facture-pro";

export const KIND_RULES: Record<
  MediaKind,
  { folder: string; maxBytes: number; formats: readonly DetectedFormat[]; delivery: "upload" | "authenticated" }
> = {
  logo: { folder: "logos", maxBytes: 2 * 1024 * 1024, formats: ["png", "jpg", "webp"], delivery: "upload" },
  photo: { folder: "photos", maxBytes: 5 * 1024 * 1024, formats: ["png", "jpg", "webp"], delivery: "upload" },
  // Preuves de paiement : confidentielles => livraison « authenticated » (URL signée obligatoire).
  payment_proof: { folder: "payment-proofs", maxBytes: 4 * 1024 * 1024, formats: ["png", "jpg", "webp", "pdf"], delivery: "authenticated" },
};

export type DetectedFormat = "png" | "jpg" | "webp" | "pdf";

const MIME: Record<DetectedFormat, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
};

/** Détecte le format RÉEL par la signature binaire (le type annoncé par le navigateur est ignoré). */
export function sniffFormat(b: Uint8Array): DetectedFormat | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "png";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp";
  if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return "pdf";
  return null;
}

export type FileCheck =
  | { ok: true; format: DetectedFormat; mime: string }
  | { ok: false; error: string };

const EXT: Record<string, DetectedFormat> = { png: "png", jpg: "jpg", jpeg: "jpg", webp: "webp", pdf: "pdf" };

/** Contrôle extension + type annoncé + taille + contenu réel. */
export function checkUpload(kind: MediaKind, name: string, declaredType: string, bytes: Uint8Array): FileCheck {
  const rules = KIND_RULES[kind];
  if (bytes.length === 0) return { ok: false, error: "Fichier vide." };
  if (bytes.length > rules.maxBytes) {
    return { ok: false, error: `Fichier trop lourd (${Math.round(rules.maxBytes / 1024 / 1024)} Mo maximum).` };
  }
  const ext = EXT[(name.split(".").pop() ?? "").toLowerCase()];
  const real = sniffFormat(bytes);
  const allowed = rules.formats.join(", ").toUpperCase().replace("JPG", "JPG/JPEG");
  if (!real || !rules.formats.includes(real)) return { ok: false, error: `Format non accepté. Formats autorisés : ${allowed}.` };
  // L'extension et le type annoncé doivent correspondre au contenu réel.
  if (!ext || ext !== real) return { ok: false, error: "L'extension du fichier ne correspond pas à son contenu." };
  if (declaredType && declaredType !== MIME[real] && !(real === "jpg" && declaredType === "image/jpg")) {
    return { ok: false, error: "Le type du fichier ne correspond pas à son contenu." };
  }
  return { ok: true, format: real, mime: MIME[real] };
}

/** Identifiant d'utilisateur utilisable dans un chemin (jamais fourni par le navigateur). */
export function isSafeUserId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,128}$/.test(id);
}

/** Chemin Cloudinary : facture-pro/users/{userId}/{logos|photos|payment-proofs}/{aléatoire}. */
export function buildPublicId(userId: string, kind: MediaKind, randomId: string): { publicId: string; folder: string } {
  if (!isSafeUserId(userId)) throw new Error("Identifiant utilisateur invalide");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(randomId)) throw new Error("Identifiant de fichier invalide");
  const folder = `${ROOT_FOLDER}/users/${userId}/${KIND_RULES[kind].folder}`;
  return { publicId: `${folder}/${randomId}`, folder };
}

/** Le public_id appartient-il bien à cet utilisateur et à ce type ? */
export function ownsPublicId(userId: string, kind: MediaKind, publicId: string): boolean {
  const prefix = `${ROOT_FOLDER}/users/${userId}/${KIND_RULES[kind].folder}/`;
  return publicId.startsWith(prefix) && /^[A-Za-z0-9_-]{8,64}$/.test(publicId.slice(prefix.length));
}

/**
 * Variantes de livraison. Une seule image est STOCKÉE (l'original déjà limité à
 * l'envoi) ; ces variantes sont des transformations à la volée mises en cache par
 * Cloudinary — aucune copie physique supplémentaire n'est créée.
 */
export const VARIANTS = {
  /** Affichage écran : format et qualité automatiques, dimensions limitées. */
  logoDisplay: "f_auto,q_auto,c_limit,w_320,h_320",
  /** PDF : @react-pdf ne lit que PNG/JPEG => PNG (transparence conservée). */
  logoPdf: "f_png,c_limit,w_600,h_600",
  photoThumb: "f_auto,q_auto,c_limit,w_480,h_480",
  photoFull: "f_auto,q_auto,c_limit,w_1600,h_1600",
} as const;

/** Transformation appliquée à l'envoi : l'original stocké ne dépasse jamais ces dimensions. */
export const INCOMING_LIMIT = { logo: 1200, photo: 2400, payment_proof: 2400 } as const;

export type Variant = keyof typeof VARIANTS;

export function deliveryUrl(cloudName: string, publicId: string, version: number | null, variant: Variant): string {
  if (!/^[a-z0-9_-]+$/i.test(cloudName)) throw new Error("Nom de cloud invalide");
  const v = version ? `v${version}/` : "";
  return `https://res.cloudinary.com/${cloudName}/image/upload/${VARIANTS[variant]}/${v}${publicId}`;
}

/** URL acceptée comme logo dans le document (uniquement notre compte Cloudinary). */
export function isTrustedLogoUrl(url: unknown, cloudName?: string): url is string {
  if (typeof url !== "string" || url.length > 600) return false;
  const base = cloudName ? `https://res.cloudinary.com/${cloudName}/image/upload/` : "https://res.cloudinary.com/";
  return url.startsWith(base) && !/[\s"'<>]/.test(url);
}
