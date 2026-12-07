/**
 * Règles de fichiers (validation, dossiers) pour stockage S3/B2.
 * Partagées client/serveur pour les contrôles.
 */
export type MediaKind = "logo" | "photo" | "payment_proof" | "expense_receipt";

export const ROOT_PREFIX = "tenants";

export const KIND_RULES: Record<
  MediaKind,
  { folder: string; maxBytes: number; formats: readonly DetectedFormat[] }
> = {
  logo: { folder: "logos", maxBytes: 2 * 1024 * 1024, formats: ["png", "jpg", "webp"] },
  photo: { folder: "photos", maxBytes: 5 * 1024 * 1024, formats: ["png", "jpg", "webp"] },
  payment_proof: { folder: "payment-proofs", maxBytes: 4 * 1024 * 1024, formats: ["png", "jpg", "webp", "pdf"] },
  expense_receipt: { folder: "expense-receipts", maxBytes: 5 * 1024 * 1024, formats: ["png", "jpg", "webp", "pdf"] },
};

export type DetectedFormat = "png" | "jpg" | "webp" | "pdf";

const MIME: Record<DetectedFormat, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
};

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
  if (!ext || ext !== real) return { ok: false, error: "L'extension du fichier ne correspond pas à son contenu." };
  if (declaredType && declaredType !== MIME[real] && !(real === "jpg" && declaredType === "image/jpg")) {
    return { ok: false, error: "Le type du fichier ne correspond pas à son contenu." };
  }
  return { ok: true, format: real, mime: MIME[real] };
}

export function isSafeUserId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,128}$/.test(id);
}
