import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { expenses } from "@/db/schema";
import { requireAccess } from "@/lib/auth/session";
import { presignGetObjectB2 } from "@/lib/storage/b2";
import { isUuid } from "@/lib/data/clients";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Redirige vers une URL présignée courte du justificatif, propriétaire vérifié en base. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireAccess("/depenses");
  if (!isUuid(id)) return new Response("Introuvable", { status: 404 });

  const [row] = await db
    .select({ receiptKey: expenses.receiptKey })
    .from(expenses)
    .where(and(eq(expenses.id, id), eq(expenses.userId, user.id)));
  if (!row?.receiptKey) return new Response("Introuvable", { status: 404 });

  try {
    const url = await presignGetObjectB2(row.receiptKey, 300);
    return Response.redirect(url, 302);
  } catch {
    return new Response("Stockage indisponible", { status: 503 });
  }
}
