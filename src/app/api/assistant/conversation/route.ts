import { NextResponse } from "next/server";
import { adminOrNull, userWithAccessOrNull } from "@/lib/auth/session";
import { listMessages, ownsConversation } from "@/lib/data/ai";

export const dynamic = "force-dynamic";

/**
 * Charge l'historique d'une conversation de l'utilisateur CONNECTÉ.
 * Le propriétaire est relu en base : un identifiant de conversation volé ne
 * donne accès à rien. Les conversations admin exigent rôle + 2FA vérifiée.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id") ?? "";
  const scope = url.searchParams.get("scope") === "admin" ? "admin" : "business";

  const me = scope === "admin" ? await adminOrNull() : await userWithAccessOrNull();
  if (!me) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });

  if (!(await ownsConversation(me.user.id, scope, id))) {
    return NextResponse.json({ error: "Conversation introuvable." }, { status: 404 });
  }

  const messages = await listMessages(id, 40);
  return NextResponse.json(
    { messages: messages.map((m) => ({ role: m.role, content: m.content })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
