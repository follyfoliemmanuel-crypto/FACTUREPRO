"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/guards";
import { removeMedia, storeMedia } from "@/lib/media/service";
import { dbJson } from "@/lib/db/server";
import { SUBSCRIPTION_PRICE_FCFA } from "@/lib/subscription";

export interface FormResult {
  ok?: boolean;
  error?: string;
  message?: string;
}

/** Déclaration de paiement : enregistrée « en attente », n'active rien. */
export async function declarePaymentAction(_: FormResult, formData: FormData): Promise<FormResult> {
  const { user } = await requireUser("/abonnement");
  const method = String(formData.get("method") ?? "");
  const months = Number(formData.get("months") ?? 1);
  const reference = String(formData.get("reference") ?? "").trim().slice(0, 60);
  const proof = formData.get("proof");

  if (!["flooz", "tmoney"].includes(method)) return { error: "Choisissez Flooz ou TMoney." };
  if (!Number.isInteger(months) || months < 1 || months > 12) return { error: "Durée invalide." };
  if (!reference && !(proof instanceof File && proof.size > 0)) {
    return { error: "Indiquez la référence de la transaction ou joignez une capture." };
  }

  // Preuve stockée sur Cloudinary en mode PRIVÉ (« authenticated ») : jamais publique.
  let proofPath: string | null = null;
  let proofMediaId: string | null = null;
  if (proof instanceof File && proof.size > 0) {
    const up = await storeMedia({ userId: user.id }, "payment_proof", proof);
    if (!up.ok) return { error: up.error };
    proofPath = up.asset.publicId;
    proofMediaId = up.mediaId;
  }

  // Le montant est recalculé ici et revérifié par la base (multiple de 2 000 FCFA).
  const res = await dbJson<{ ok: boolean; error?: string }>({ userId: user.id }, "app.declare_payment", [
    method,
    months * SUBSCRIPTION_PRICE_FCFA,
    reference || null,
    proofPath,
  ]);
  if (!res.ok) {
    // Déclaration refusée : la preuve non rattachée est retirée de Cloudinary.
    if (proofMediaId) await removeMedia({ userId: user.id }, "payment_proof", proofMediaId).catch(() => undefined);
    return { error: res.error ?? "Déclaration impossible." };
  }
  revalidatePath("/abonnement");
  return { ok: true, message: "Paiement déclaré. Votre abonnement sera activé après vérification." };
}

export async function redeemCodeAction(_: FormResult, formData: FormData): Promise<FormResult> {
  const { user } = await requireUser("/abonnement");
  const code = String(formData.get("code") ?? "").slice(0, 40);
  if (!code.trim()) return { error: "Saisissez votre code." };
  const res = await dbJson<{ ok: boolean; error?: string; end_date?: string }>(
    { userId: user.id },
    "app.redeem_code",
    [code],
  );
  if (!res.ok) return { error: res.error ?? "Code invalide." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Code accepté : votre abonnement est actif." };
}
