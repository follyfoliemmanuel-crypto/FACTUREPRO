/** Durée de validité d'une vérification 2FA admin (identique à app.settings.admin_mfa_hours). */
export const ADMIN_MFA_HOURS = 12;

/** Où envoyer un administrateur selon l'état de sa 2FA (règle pure, testée). */
export function adminMfaStep(
  user: { twoFactorEnabled: boolean; mfaVerifiedAt: Date | null },
  now: Date = new Date(),
): "configurer" | "verifier" | "ok" {
  if (!user.twoFactorEnabled) return "configurer";
  const at = user.mfaVerifiedAt?.getTime();
  if (!at || Number.isNaN(at)) return "verifier";
  const age = now.getTime() - at;
  return age >= 0 && age < ADMIN_MFA_HOURS * 3600_000 ? "ok" : "verifier";
}

/** Code TOTP saisi : 6 chiffres, espaces tolérés. Renvoie null si invalide. */
export function normalizeTotpCode(raw: unknown): string | null {
  const code = String(raw ?? "").replace(/\s/g, "");
  return /^\d{6}$/.test(code) ? code : null;
}
