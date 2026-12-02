import { auth } from "@/lib/auth/neon";

/**
 * Le middleware ne fait que vérifier qu'une session existe (et la rafraîchir).
 * Il ne décide JAMAIS du rôle admin ni de l'abonnement : ces contrôles sont
 * refaits côté serveur (layouts, actions, routes) et dans la base elle-même.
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
