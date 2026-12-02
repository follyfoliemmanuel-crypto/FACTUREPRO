import "server-only";
import { del, get, put } from "@vercel/blob";

/**
 * Stockage Vercel Blob en mode PRIVÉ (BLOB_READ_WRITE_TOKEN côté serveur).
 * Les preuves de paiement ne sont jamais publiques : elles ne sont servies que
 * par une route serveur réservée aux administrateurs (2FA comprise).
 */
export const PROOF_MAX_BYTES = 4 * 1024 * 1024;

const SIGNATURES: { type: string; ext: string; test: (b: Uint8Array) => boolean }[] = [
  { type: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/png", ext: "png", test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  {
    type: "image/webp",
    ext: "webp",
    test: (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
  },
  { type: "application/pdf", ext: "pdf", test: (b) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 },
];

/** Détecte le vrai type du fichier par sa signature (on ignore le type déclaré par le navigateur). */
export function sniffFileType(bytes: Uint8Array) {
  return SIGNATURES.find((s) => s.test(bytes)) ?? null;
}

export async function uploadPaymentProof(userId: string, file: File) {
  if (file.size === 0) return { error: "Fichier vide." } as const;
  if (file.size > PROOF_MAX_BYTES) return { error: "Preuve trop lourde (4 Mo maximum)." } as const;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffFileType(bytes);
  if (!kind) return { error: "Format accepté : photo (JPG, PNG, WebP) ou PDF." } as const;
  const pathname = `payment-proofs/${userId}/${crypto.randomUUID()}.${kind.ext}`;
  await put(pathname, Buffer.from(bytes), {
    access: "private",
    contentType: kind.type,
    addRandomSuffix: false,
  });
  return { pathname, contentType: kind.type } as const;
}

export async function deleteBlob(pathname: string) {
  await del(pathname).catch(() => undefined);
}

export async function readPrivateBlob(pathname: string) {
  return get(pathname, { access: "private" });
}
