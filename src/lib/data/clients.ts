import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { normalizeTogoPhone } from "@/lib/phone";

export type Client = typeof clients.$inferSelect;
export type ClientErrors = Partial<Record<"name" | "phone" | "neighborhood", string>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export const MAX_CLIENTS = 2000;

export function validateClient(raw: { name?: unknown; phone?: unknown; neighborhood?: unknown }) {
  const name = String(raw.name ?? "").trim();
  const phoneRaw = String(raw.phone ?? "").trim();
  const neighborhood = String(raw.neighborhood ?? "").trim();
  const errors: ClientErrors = {};
  if (!name) errors.name = "Indiquez le nom du client.";
  else if (name.length > 120) errors.name = "120 caractères maximum.";
  let phone = "";
  if (phoneRaw) {
    const p = normalizeTogoPhone(phoneRaw);
    if (p.ok) phone = p.national;
    else errors.phone = p.error;
  }
  if (neighborhood.length > 120) errors.neighborhood = "120 caractères maximum.";
  return { value: { name, phone, neighborhood }, errors };
}

export async function listClients(userId: string): Promise<Client[]> {
  return db.select().from(clients).where(eq(clients.userId, userId)).orderBy(asc(clients.name)).limit(MAX_CLIENTS);
}

export async function saveClient(
  userId: string,
  raw: { id?: unknown; name?: unknown; phone?: unknown; neighborhood?: unknown },
): Promise<{ ok: true; client: Client } | { ok: false; errors: ClientErrors; error?: string }> {
  const { value, errors } = validateClient(raw);
  if (Object.keys(errors).length) return { ok: false, errors };
  if (raw.id !== undefined && raw.id !== null && raw.id !== "") {
    if (!isUuid(raw.id)) return { ok: false, errors: {}, error: "Client introuvable." };
    const [c] = await db
      .update(clients)
      .set({ ...value, updatedAt: sql`now()` })
      .where(and(eq(clients.id, raw.id), eq(clients.userId, userId)))
      .returning();
    return c ? { ok: true, client: c } : { ok: false, errors: {}, error: "Client introuvable." };
  }
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(clients).where(eq(clients.userId, userId));
  if (n >= MAX_CLIENTS) return { ok: false, errors: {}, error: `Limite de ${MAX_CLIENTS} clients atteinte.` };
  const [c] = await db.insert(clients).values({ userId, ...value }).returning();
  return { ok: true, client: c };
}

export async function deleteClient(userId: string, id: unknown): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await db.delete(clients).where(and(eq(clients.id, id), eq(clients.userId, userId))).returning({ id: clients.id });
  return rows.length > 0;
}
