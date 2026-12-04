import "server-only";
import type { Tx } from "@/db";
import { db } from "@/db";
import { auditLog } from "@/db/schema";

/** Journal des actions sensibles (paiements, codes, comptes). Jamais de secret dedans. */
export async function audit(
  actorId: string | null,
  action: string,
  targetId: string | null = null,
  details: Record<string, unknown> = {},
  tx?: Tx,
): Promise<void> {
  await (tx ?? db).insert(auditLog).values({ actorId, action, targetId, details });
}
