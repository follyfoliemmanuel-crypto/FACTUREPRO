/**
 * Points d'entrée Better Auth ouverts au navigateur (/api/auth/...).
 *
 * Liste BLANCHE : tout le reste répond 404. Connexion/inscription par mot de
 * passe, réinitialisation, 2FA et changement d'e-mail passent obligatoirement
 * par les actions serveur de FACTURE PRO, qui appliquent la limitation des
 * tentatives, la journalisation et les règles admin. Sinon un attaquant
 * pourrait les contourner en appelant directement /api/auth/sign-in/email.
 */
const OPEN: Record<string, RegExp[]> = {
  GET: [
    /^get-session$/,
    /^callback\/google$/, // retour de Google après « Continuer avec Google »
    /^reset-password\/[A-Za-z0-9._~-]{10,512}$/, // lien reçu par e-mail → redirige vers la page de l'app
    /^error$/,
    /^ok$/,
  ],
  POST: [/^sign-in\/social$/, /^sign-out$/],
};

/** `pathname` est le chemin complet de la requête (ex. /api/auth/get-session). */
export function isOpenAuthEndpoint(method: string, pathname: string, basePath = "/api/auth"): boolean {
  if (!pathname.startsWith(`${basePath}/`)) return false;
  const rest = pathname.slice(basePath.length + 1).replace(/\/+$/, "");
  if (rest.includes("..") || rest.includes("//")) return false;
  return (OPEN[method.toUpperCase()] ?? []).some((re) => re.test(rest));
}
