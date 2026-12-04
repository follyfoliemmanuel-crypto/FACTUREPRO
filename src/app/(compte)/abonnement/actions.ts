"use server";
import { revalidatePath } from "next/cache";
import { getCurrent } from "@/lib/auth/session";
import { declarePayment, redeemCode } from "@/lib/data/subscription";
import { formatDate } from "@/lib/dates";

export interface FormResult {
  ok?: boolean;
  error?: string;
  message?: string;
}

async function activeUser() {
  const current = await getCurrent();
  return current && current.profile.status === "active" ? current : null;
}

export async function declarePaymentAction(_: FormResult, formData: FormData): Promise<FormResult> {
  const me = await activeUser();
  if (!me) return { error: "Session expirée : reconnectez-vous." };
  const r = await declarePayment(me.user.id, {
    method: formData.get("method"),
    phone: formData.get("phone"),
    reference: formData.get("reference"),
  });
  if (!r.ok) return { error: r.error };
  revalidatePath("/abonnement");
  return { ok: true, message: "Paiement déclaré. Votre abonnement sera activé après vérification (en général sous 24 h)." };
}

export async function redeemCodeAction(_: FormResult, formData: FormData): Promise<FormResult> {
  const me = await activeUser();
  if (!me) return { error: "Session expirée : reconnectez-vous." };
  const r = await redeemCode(me.user.id, formData.get("code"));
  if (!r.ok) return { error: r.error };
  revalidatePath("/", "layout");
  return { ok: true, message: `Abonnement actif jusqu'au ${formatDate(r.endsAt)}. Bon travail !` };
}
