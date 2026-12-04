"use server";
import { revalidatePath } from "next/cache";
import { userWithAccessOrNull } from "@/lib/auth/session";
import { CloudinaryError, destroyAsset, mediaUrl, uploadForUser } from "@/lib/cloudinary/server";
import { deleteClient, saveClient, type Client, type ClientErrors } from "@/lib/data/clients";
import { deleteDocument, saveDocument, setDocumentStatus, type DocumentInput, type SaveResult } from "@/lib/data/documents";
import { saveBrand, saveCompany, setLogo } from "@/lib/data/profile";
import type { CompanyErrors } from "@/lib/company";

/**
 * Actions de l'espace de travail. L'identité vient TOUJOURS de la session
 * serveur (Better Auth) ; abonnement et statut du compte sont revérifiés à
 * chaque appel. Le navigateur n'envoie jamais d'identifiant d'utilisateur.
 */
const DENIED = { ok: false as const, error: "Session expirée ou abonnement inactif. Rechargez la page." };

export async function saveCompanyAction(
  input: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; error: string; errors?: CompanyErrors }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const r = await saveCompany(me.user.id, input);
  if (!r.ok) return { ok: false, error: "Certains champs sont à corriger.", errors: r.errors };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveBrandAction(brand: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  await saveBrand(me.user.id, brand);
  return { ok: true };
}

export interface LogoResult {
  ok: boolean;
  error?: string;
  logo?: { pdfUrl: string; displayUrl: string };
}

export async function uploadLogoAction(formData: FormData): Promise<LogoResult> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Aucun fichier reçu." };
  try {
    const up = await uploadForUser(me.user.id, "logo", file);
    if ("error" in up) return { ok: false, error: up.error };
    const old = await setLogo(me.user.id, up.publicId, up.version);
    if (old) await destroyAsset(old, "upload").catch((e) => console.error("[logo] ancien fichier non supprimé", e));
    revalidatePath("/", "layout");
    return {
      ok: true,
      logo: { pdfUrl: mediaUrl(up.publicId, up.version, "logoPdf"), displayUrl: mediaUrl(up.publicId, up.version, "logoDisplay") },
    };
  } catch (e) {
    console.error("[logo] envoi", e);
    return { ok: false, error: e instanceof CloudinaryError ? e.message : "L'envoi du logo a échoué. Réessayez." };
  }
}

export async function removeLogoAction(): Promise<{ ok: boolean; error?: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const old = await setLogo(me.user.id, null, null);
  if (old) await destroyAsset(old, "upload").catch((e) => console.error("[logo] suppression", e));
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveDocumentAction(input: DocumentInput): Promise<SaveResult> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const r = await saveDocument(me.user.id, input);
  if (r.ok) revalidatePath("/documents");
  return r;
}

export async function setDocumentStatusAction(id: string, status: string): Promise<{ ok: boolean; error?: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const ok = await setDocumentStatus(me.user.id, id, status);
  if (ok) revalidatePath("/documents");
  return ok ? { ok } : { ok, error: "Statut impossible pour ce document." };
}

export async function deleteDocumentAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const ok = await deleteDocument(me.user.id, id);
  if (ok) revalidatePath("/documents");
  return ok ? { ok } : { ok, error: "Document introuvable." };
}

export async function saveClientAction(input: {
  id?: string;
  name: string;
  phone: string;
  neighborhood: string;
}): Promise<{ ok: true; client: Client } | { ok: false; error?: string; errors?: ClientErrors }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const r = await saveClient(me.user.id, input);
  if (r.ok) revalidatePath("/clients");
  return r;
}

export async function deleteClientAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const ok = await deleteClient(me.user.id, id);
  if (ok) revalidatePath("/clients");
  return ok ? { ok } : { ok, error: "Client introuvable." };
}
