"use server";
import { requireAccess } from "@/lib/auth/session";
import { redeemCode } from "@/lib/data/subscription";

export async function activateWithCodeAction(code: string): Promise<{ ok: boolean; message?: string; error?: string; endsAt?: string }> {
  const { user } = await requireAccess();
  const res = await redeemCode(user.id, code);
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, message: "Compte activé avec succès.", endsAt: res.endsAt.toISOString() };
}
