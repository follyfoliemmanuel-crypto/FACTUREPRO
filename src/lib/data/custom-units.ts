import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { customUnits } from "@/db/schema";

export async function listCustomUnits(userId: string): Promise<string[]> {
  const rows = await db.select({ name: customUnits.name }).from(customUnits).where(eq(customUnits.userId, userId)).orderBy(asc(customUnits.name));
  return rows.map((r) => r.name);
}

export async function addCustomUnit(userId: string, rawName: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const name = String(rawName ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  if (!name) return { ok: false, error: "Unité requise." };
  if (name.toLowerCase() === "autre") return { ok: false, error: "Choisissez un libellé différent." };
  await db.insert(customUnits).values({ userId, name }).onConflictDoNothing();
  return { ok: true };
}

export async function deleteCustomUnit(userId: string, id: string): Promise<void> {
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) return;
  await db.delete(customUnits).where(and(eq(customUnits.id, id), eq(customUnits.userId, userId)));
}
