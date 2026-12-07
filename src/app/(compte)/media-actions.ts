"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { uploadForUserB2, deleteObjectB2, StorageError } from "@/lib/storage/b2";

/**
 * Actions photos de l'entreprise. Stockage Backblaze B2 privé, isolation par
 * entreprise dans le chemin (`tenants/{userId}/photos/...`).
 *
 * Les photos ne sont pas encore exposées dans l'interface : la fonction reste
 * disponible côté serveur sans dépendre d'un service retiré.
 */
export interface UploadedPhoto {
  ok: boolean;
  error?: string;
  key?: string;
}

export async function uploadPhotoAction(formData: FormData): Promise<UploadedPhoto> {
  const { user } = await requireUser("/entreprise");
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Aucun fichier reçu." };
  try {
    const up = await uploadForUserB2(user.id, "photo", file);
    if ("error" in up) return { ok: false, error: up.error };
    revalidatePath("/entreprise");
    return { ok: true, key: up.key };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof StorageError ? e.message : "L'envoi de la photo a échoué.",
    };
  }
}

export async function removePhotoAction(key: string): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requireUser("/entreprise");
  // Un utilisateur ne peut supprimer que ses propres objets.
  if (typeof key !== "string" || !key.startsWith(`tenants/${user.id}/photos/`)) {
    return { ok: false, error: "Photo invalide." };
  }
  await deleteObjectB2(key);
  revalidatePath("/entreprise");
  return { ok: true };
}
