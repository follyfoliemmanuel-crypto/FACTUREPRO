import "server-only";
import { assertDatabaseConfigured, pool } from "@/db";

/**
 * Appels aux fonctions SQL métier (schéma `app`) depuis le serveur UNIQUEMENT.
 *
 * Chaque appel s'exécute dans une transaction où l'identité est fixée par
 * `set_config(..., true)` (portée : la transaction). Ces valeurs proviennent
 * TOUJOURS de la session Better Auth vérifiée côté serveur, jamais du navigateur :
 *  - app.user_id    : l'utilisateur connecté ;
 *  - app.session_id : sa session (la base y vérifie la 2FA des admins).
 */
export interface DbContext {
  userId: string | null;
  sessionId?: string | null;
}

export class DbError extends Error {
  constructor(
    message: string,
    public code: string | undefined,
    public kind: "auth" | "forbidden" | "mfa" | "disabled" | "other",
  ) {
    super(message);
  }
}

export function classifyDbError(e: unknown): DbError {
  const err = e as { message?: string; code?: string };
  const msg = err?.message ?? "Erreur base de données";
  if (msg.includes("MFA_REQUIRED")) return new DbError(msg, err.code, "mfa");
  if (msg.includes("Compte désactivé")) return new DbError(msg, err.code, "disabled");
  if (err.code === "28000") return new DbError(msg, err.code, "auth");
  if (err.code === "42501") return new DbError(msg, err.code, "forbidden");
  return new DbError(msg, err.code, "other");
}

/**
 * Exécute une requête paramétrée ($1, $2…) avec l'identité de la requête.
 * Les paramètres sont toujours passés séparément (aucune concaténation SQL).
 */
export async function dbQuery<T = Record<string, unknown>>(
  ctx: DbContext,
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  assertDatabaseConfigured();
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(
      "select set_config('app.user_id', $1, true), set_config('app.session_id', $2, true)",
      [ctx.userId ?? "", ctx.sessionId ?? ""],
    );
    const res = await client.query(text, params);
    await client.query("commit");
    return res.rows as T[];
  } catch (e) {
    await client.query("rollback").catch(() => undefined);
    throw classifyDbError(e);
  } finally {
    client.release();
  }
}

const FN_NAME = /^app\.[a-z_]+$/;

/** Appel d'une fonction SQL renvoyant un jsonb unique. */
export async function dbJson<T>(ctx: DbContext, fn: string, params: unknown[] = []): Promise<T> {
  if (!FN_NAME.test(fn)) throw new Error("Nom de fonction invalide");
  const placeholders = params.map((_, i) => `$${i + 1}`).join(", ");
  const rows = await dbQuery<{ r: T }>(ctx, `select ${fn}(${placeholders}) as r`, params);
  return rows[0]?.r as T;
}

/** Appel d'une fonction SQL renvoyant une table. */
export async function dbRows<T>(ctx: DbContext, fn: string, params: unknown[] = []): Promise<T[]> {
  if (!FN_NAME.test(fn)) throw new Error("Nom de fonction invalide");
  const placeholders = params.map((_, i) => `$${i + 1}`).join(", ");
  return dbQuery<T>(ctx, `select * from ${fn}(${placeholders})`, params);
}
