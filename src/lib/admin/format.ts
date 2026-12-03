/** Formats d'affichage admin (fuseau de Lomé : UTC+0, identique à GMT). */
const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export function formatDateTime(iso: string | null | undefined, withTime = false): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const date = `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  if (!withTime) return date;
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${date} à ${hh}h${mm}`;
}

export function formatMonthLabel(iso: string): string {
  const d = new Date(iso);
  return `${MONTHS_SHORT[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
}

/** Jours restants (négatif si dépassé). */
export function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

export const PAGE_SIZE = 25;

export function pageFromParam(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
}

export const ACTION_LABELS: Record<string, string> = {
  "admin.bootstrap": "Initialisation du premier administrateur",
  "admin.granted": "Rôle administrateur attribué",
  "admin.revoked": "Rôle administrateur retiré",
  "admin.mfa_enrolled": "Double authentification configurée",
  "admin.mfa_verified": "Connexion admin (2FA validée)",
  "admin.mfa_reset": "2FA réinitialisée",
  "account.disabled": "Compte désactivé",
  "account.enabled": "Compte réactivé",
  "subscription.granted": "Abonnement activé / prolongé",
  "subscription.deactivated": "Abonnement désactivé",
  "payment.declared": "Paiement déclaré",
  "payment.validated": "Paiement validé",
  "payment.rejected": "Paiement refusé",
  "code.generated": "Codes générés",
  "code.revoked": "Code révoqué",
  "code.redeemed": "Code utilisé",
  "security.alert_acknowledged": "Alerte de sécurité traitée",
  "security.lock_lifted": "Blocage de connexion levé",
};

export const AUTH_EVENT_LABELS: Record<string, string> = {
  login_success: "Connexion réussie",
  login_failure: "Connexion échouée",
  logout: "Déconnexion",
  signup: "Inscription",
  signup_failure: "Inscription échouée",
  password_reset_request: "Demande de réinitialisation",
  password_reset_completed: "Réinitialisation du mot de passe",
  account_locked: "Compte temporairement bloqué",
  suspicious_activity: "Activité suspecte",
};

export const FAILURE_LABELS: Record<string, string> = {
  invalid_password: "Mot de passe incorrect",
  unknown_email: "Adresse e-mail inexistante",
  rate_limited: "Limite de tentatives",
  locked: "Tentative pendant un blocage",
  provider_error: "Incident du service de connexion",
  validation: "Données invalides",
  email_taken: "Adresse déjà utilisée",
  invalid_token: "Lien invalide ou expiré",
};

export const ALERT_LABELS: Record<string, { title: string; text: string }> = {
  failure_spike: { title: "Pic d'échecs de connexion", text: "Nombre anormal de tentatives échouées sur la plateforme." },
  credential_stuffing: { title: "Attaque sur plusieurs comptes", text: "Une même IP a visé plusieurs comptes différents." },
  ip_bruteforce: { title: "Force brute depuis une IP", text: "Échecs répétés depuis une même adresse IP." },
  account_targeted: { title: "Compte ciblé", text: "Un même compte a été bloqué plusieurs fois en 24 h." },
  reset_abuse: { title: "Abus de réinitialisation", text: "Demandes de mot de passe oublié répétées depuis une IP." },
};
