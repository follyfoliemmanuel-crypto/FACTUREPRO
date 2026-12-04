/**
 * Points d'entrée Better Auth ouverts au navigateur (/api/auth/...).
 *
 * Liste BLANCHE : tout le reste répond 404. La 2FA, le changement d'e-mail,
 * la suppression de compte et les autres fonctions ne sont pas exposés :
 * la 2FA passe par les actions serveur de FACTURE PRO (règles admin).
 * Les points ouverts sont protégés par la limitation de débit de Better Auth.
 */
const OPEN: Record<string, RegExp[]> = {
  GET: [
    /^get-session$/,
    /^callback\/google$/, // retour de Google après « Continuer avec Google »
    /^reset-password\/[A-Za-z0-9._~-]{10,512}$/, // lien reçu par e-mail → page de l'app
    /^error$/,
    /^ok$/,
  ],
  POST: [
    /^sign-in\/email$/,
    /^sign-up\/email$/,
    /^sign-in\/social$/,
    /^sign-out$/,
    /^request-password-reset$/,
    /^reset-password$/,
  ],
};

/** `pathname` est le chemin complet de la requête (ex. /api/auth/get-session). */
export function isOpenAuthEndpoint(method: string, pathname: string, basePath = "/api/auth"): boolean {
  if (!pathname.startsWith(`${basePath}/`)) return false;
  const rest = pathname.slice(basePath.length + 1).replace(/\/+$/, "");
  if (rest.includes("..") || rest.includes("//")) return false;
  return (OPEN[method.toUpperCase()] ?? []).some((re) => re.test(rest));
}
