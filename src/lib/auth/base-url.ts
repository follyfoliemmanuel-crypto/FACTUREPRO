/**
 * URL publique de l'application, utilisée par Better Auth (retour Google,
 * liens de réinitialisation). Ordre : BETTER_AUTH_URL, APP_URL, puis les
 * variables fournies automatiquement par Vercel, puis localhost en local.
 */
export function appBaseUrl(env: Record<string, string | undefined> = process.env): string {
  const valid = (v: string | undefined) => (v && /^https?:\/\/[^\s/]+$/.test(v.replace(/\/$/, "")) ? v.replace(/\/$/, "") : null);
  const explicit = valid(env.BETTER_AUTH_URL) ?? valid(env.APP_URL);
  if (explicit) return explicit;
  if (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (env.VERCEL_URL) return `https://${env.VERCEL_URL}`; // déploiements de prévisualisation
  return "http://localhost:3000";
}
