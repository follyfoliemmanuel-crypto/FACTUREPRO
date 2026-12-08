"use server";
import { revalidatePath } from "next/cache";
import { userWithAccessOrNull } from "@/lib/auth/session";
import { deleteObjectB2, StorageError, uploadForUserB2 } from "@/lib/storage/b2";
import { deleteClient, saveClient, type Client, type ClientErrors } from "@/lib/data/clients";
import { convertDevisToFacture, deleteDocument, saveDocument, setDocumentStatus, type DocumentInput, type SaveResult } from "@/lib/data/documents";
import { saveBrand, saveCompany, saveDocumentSettings, setLogo, companyOf } from "@/lib/data/profile";
import { deleteExpense, saveExpense, type ExpenseInput } from "@/lib/data/expenses";
import { addDocumentPayment, deleteDocumentPayment, type PaymentInput } from "@/lib/data/payments";
import type { CompanyErrors } from "@/lib/company";
import { DEFAULT_DOCUMENT_CUSTOMIZATION, parseDocumentCustomization, type DocumentCustomization } from "@/lib/documents/customization";
import { addCustomUnit } from "@/lib/data/custom-units";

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

export async function saveDocumentSettingsAction(settings: DocumentCustomization): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  await saveDocumentSettings(me.user.id, settings);
  revalidatePath("/entreprise/personnalisation");
  revalidatePath("/documents");
  return { ok: true };
}

export async function resetDocumentSettingsAction(): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  await saveDocumentSettings(me.user.id, DEFAULT_DOCUMENT_CUSTOMIZATION);
  revalidatePath("/entreprise/personnalisation");
  revalidatePath("/documents");
  return { ok: true };
}

export async function addCustomUnitAction(name: string): Promise<{ ok: boolean; error?: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const r = await addCustomUnit(me.user.id, name);
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath("/entreprise/personnalisation");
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
    const up = await uploadForUserB2(me.user.id, "logo", file);
    if ("error" in up) return { ok: false, error: up.error };
    const oldKey = await setLogo(me.user.id, up.key);
    if (oldKey) await deleteObjectB2(oldKey).catch((e) => console.error("[logo] ancien fichier non supprimé", e));
    revalidatePath("/", "layout");
    const { presignGetObjectB2 } = await import("@/lib/storage/b2");
    const url = await presignGetObjectB2(up.key, 3600).catch(() => "");
    return {
      ok: true,
      logo: { pdfUrl: url, displayUrl: url },
    };
  } catch (e) {
    console.error("[logo] envoi", e);
    return { ok: false, error: e instanceof StorageError ? e.message : "L'envoi du logo a échoué. Réessayez." };
  }
}

export async function removeLogoAction(): Promise<{ ok: boolean; error?: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const oldKey = await setLogo(me.user.id, null);
  if (oldKey) await deleteObjectB2(oldKey).catch((e) => console.error("[logo] suppression", e));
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

export async function convertDevisToFactureAction(id: string): Promise<SaveResult> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const r = await convertDevisToFacture(me.user.id, id);
  if (r.ok) {
    revalidatePath("/documents");
    revalidatePath(`/documents/${id}`);
  }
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

// --- Dépenses ----------------------------------------------------------------

export async function saveExpenseAction(
  input: ExpenseInput,
): Promise<{ ok: true } | { ok: false; error: string; errors?: Record<string, string> }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const r = await saveExpense(me.user.id, input);
  if (!r.ok) return { ok: false, error: r.error, errors: r.errors };
  revalidatePath("/depenses");
  return { ok: true };
}

export async function deleteExpenseAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const r = await deleteExpense(me.user.id, id);
  if (!r.ok) return { ok: false, error: "Dépense introuvable." };
  if (r.receiptKey) await deleteObjectB2(r.receiptKey).catch(() => undefined);
  revalidatePath("/depenses");
  return { ok: true };
}

export async function uploadExpenseReceiptAction(
  formData: FormData,
): Promise<{ ok: true; key: string; url: string } | { ok: false; error: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Aucun fichier reçu." };
  try {
    const up = await uploadForUserB2(me.user.id, "expense_receipt", file);
    if ("error" in up) return { ok: false, error: up.error };
    const { presignGetObjectB2 } = await import("@/lib/storage/b2");
    const url = await presignGetObjectB2(up.key, 3600).catch(() => "");
    return { ok: true, key: up.key, url };
  } catch (e) {
    console.error("[dépense] justificatif", e);
    return { ok: false, error: e instanceof StorageError ? e.message : "L'envoi du justificatif a échoué." };
  }
}

// --- Règlements des factures -------------------------------------------------

export async function addPaymentAction(
  input: PaymentInput,
): Promise<{ ok: true; remaining: number; status: string } | { ok: false; error: string; errors?: Record<string, string> }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const r = await addDocumentPayment(me.user.id, input);
  if (!r.ok) return { ok: false, error: r.error, errors: r.errors };
  revalidatePath("/documents");
  if (typeof input.documentId === "string") revalidatePath(`/documents/${input.documentId}`);
  return { ok: true, remaining: r.remaining, status: r.status };
}

export async function deletePaymentAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const me = await userWithAccessOrNull();
  if (!me) return DENIED;
  const r = await deleteDocumentPayment(me.user.id, id);
  if (!r.ok) return { ok: false, error: "Règlement introuvable." };
  if (r.proofKey) await deleteObjectB2(r.proofKey).catch(() => undefined);
  revalidatePath("/documents");
  return { ok: true };
}

