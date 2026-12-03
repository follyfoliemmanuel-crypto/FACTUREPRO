import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth/auth";
import { isOpenAuthEndpoint } from "@/lib/auth/http-allowlist";

/** API Better Auth, limitée à la liste blanche de src/lib/auth/http-allowlist.ts. */
const handlers = toNextJsHandler(auth);
const notFound = () => new Response("Not Found", { status: 404 });

export async function GET(req: Request) {
  return isOpenAuthEndpoint("GET", new URL(req.url).pathname) ? handlers.GET(req) : notFound();
}

export async function POST(req: Request) {
  return isOpenAuthEndpoint("POST", new URL(req.url).pathname) ? handlers.POST(req) : notFound();
}
