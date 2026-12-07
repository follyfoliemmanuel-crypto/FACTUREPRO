import "server-only";

/**
 * Compatibilité avec l'ancienne API de garde (V1).
 * La vérification réelle (rôle, statut, abonnement, 2FA) est centralisée dans
 * `@/lib/auth/session` ; ce module ne fait que réexporter les bonnes fonctions
 * pour éviter qu'un ancien import ne casse le build.
 */
export { requireUser, requireAccess, requireAdmin, adminOrNull } from "./session";
