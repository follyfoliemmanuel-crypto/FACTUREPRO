import { auth } from "@/lib/auth/neon";

/**
 * Proxy des API Neon Auth (session, Google, déconnexion…).
 *
 * Les points d'entrée e-mail/mot de passe sont FERMÉS ici : connexion, inscription
 * et réinitialisation passent obligatoirement par les actions serveur de
 * FACTURE PRO, qui appliquent la limitation des tentatives et la journalisation.
 * Sinon, un attaquant pourrait contourner ces protections en appelant directement
 * /api/auth/sign-in/email.
 */
const handlers = auth.handler();

const CLOSED = new Set([
  "sign-in/email",
  "sign-up/email",
  "request-password-reset",
  "forget-password",
  "reset-password",
  "forget-password/email-otp",
  "change-password",
]);

type Ctx = { params: Promise<{ path: string[] }> };

async function closed(ctx: Ctx): Promise<boolean> {
  const { path } = await ctx.params;
  return CLOSED.has((path ?? []).join("/").toLowerCase());
}

const notFound = () => new Response("Not Found", { status: 404 });

export async function GET(req: Request, ctx: Ctx) {
  return handlers.GET(req, ctx);
}
export async function POST(req: Request, ctx: Ctx) {
  return (await closed(ctx)) ? notFound() : handlers.POST(req, ctx);
}
export async function PUT(req: Request, ctx: Ctx) {
  return (await closed(ctx)) ? notFound() : handlers.PUT(req, ctx);
}
export async function PATCH(req: Request, ctx: Ctx) {
  return (await closed(ctx)) ? notFound() : handlers.PATCH(req, ctx);
}
export async function DELETE(req: Request, ctx: Ctx) {
  return (await closed(ctx)) ? notFound() : handlers.DELETE(req, ctx);
}
