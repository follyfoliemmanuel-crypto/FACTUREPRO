import { auth } from "@/lib/auth/neon";

/**
 * Next.js 16 : `proxy.ts` remplace `middleware.ts` (runtime Node.js).
 *
 * Le proxy ne fait que vérifier qu'une session existe (et la rafraîchir).
 * Il ne décide JAMAIS du rôle admin ni de l'abonnement : ces contrôles sont
 * refaits côté serveur (layouts, pages, actions, routes) et dans la base.
 * Forme d'export conforme à la documentation Neon Auth pour Next.js 16.
 */
export default auth.middleware({
  loginUrl: "/connexion",
  publicRoutes: ["/", "/connexion", "/inscription", "/compte-desactive"],
});

export const config = {
  matcher: [
    "/tableau-de-bord/:path*",
    "/documents/:path*",
    "/clients/:path*",
    "/entreprise/:path*",
    "/abonnement/:path*",
    "/admin/:path*",
  ],
};
