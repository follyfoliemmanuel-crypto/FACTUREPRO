import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Next.js 16 : `proxy.ts` remplace `middleware.ts`.
 *
 * Redirection rapide vers /connexion quand aucun cookie de session n'est
 * présent. Ce n'est PAS un contrôle de sécurité : la session, le rôle admin,
 * la 2FA et l'abonnement sont vérifiés en base dans chaque page, action et
 * route (src/lib/auth/guards.ts), puis à nouveau par les fonctions SQL.
 */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  const url = new URL("/connexion", request.url);
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/tableau-de-bord/:path*",
    "/documents/:path*",
    "/clients/:path*",
    "/entreprise/:path*",
    "/modeles/:path*",
    "/abonnement/:path*",
    "/activation/:path*",
    "/parametres/:path*",
    "/depenses/:path*",
    "/rapports/:path*",
    "/assistant/:path*",
    "/aide/:path*",
    "/admin/:path*",
  ],
};
