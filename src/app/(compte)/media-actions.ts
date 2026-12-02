"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/guards";
import { logoRef, removeMedia, storeMedia, type LogoRef } from "@/lib/media/service";

/**
 * Actions fichiers de l'utilisateur connecté. L'identité vient de la session
 * vérifiée côté serveur : le navigateur n'envoie jamais d'identifiant ni de chemin.
 */
export interface LogoResult {
  ok: boolean;
  error?: string;
  logo?: LogoRef;
}

export async function uploadLogoAction(formData: FormData): Promise<LogoResult> {
  const { user } = await requireUser("/entreprise");
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Aucun fichier reçu." };
  const r = await storeMedia({ userId: user.id }, "logo", file);
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath("/", "layout");
  return { ok: true, logo: logoRef(r.asset.publicId, r.asset.version) };
}

export async function removeLogoAction(): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requireUser("/entreprise");
  const r = await removeMedia({ userId: user.id }, "logo");
  if (r.ok) revalidatePath("/", "layout");
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

export async function uploadPhotoAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requireUser("/entreprise");
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Aucun fichier reçu." };
  const r = await storeMedia({ userId: user.id }, "photo", file);
  if (r.ok) revalidatePath("/entreprise");
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

export async function removePhotoAction(mediaId: string): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requireUser("/entreprise");
  if (!/^[0-9a-f-]{36}$/i.test(mediaId)) return { ok: false, error: "Photo invalide." };
  const r = await removeMedia({ userId: user.id }, "photo", mediaId);
  if (r.ok) revalidatePath("/entreprise");
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}
