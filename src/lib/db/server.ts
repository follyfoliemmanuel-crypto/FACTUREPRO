import "server-only";
import { neon } from "@neondatabase/serverless";

/**
 * Accès à Neon depuis le serveur Next.js UNIQUEMENT ("server-only").
 *
 * DATABASE_URL doit utiliser le rôle restreint `facturepro_app`, jamais
 * neondb_owner. Chaque appel s'exécute dans une transaction où l'identité est
 * fixée par `set_config(..., true)` (portée : la transaction). L'identifiant
 * provient TOUJOURS de la session Neon Auth vérifiée côté serveur.
 */
const connectionString = process.env.DATABASE_URL;

function client() {
  if (!connectionString) {
    throw new Error("DATABASE_URL manquante : configurez la connexion Neon (rôle facturepro_app).");
  }
  return neon(connectionString);
}

export interface DbContext {
  userId: string | null;
  mfaToken?: string | null;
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

function classify(e: unknown): DbError {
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
  const sql = client();
  try {
    const results = await sql.transaction([
      sql.query("select set_config('app.user_id', $1, true)", [ctx.userId ?? ""]),
      sql.query("select set_config('app.mfa_token', $1, true)", [ctx.mfaToken ?? ""]),
      sql.query(text, params),
    ]);
    return results[2] as T[];
  } catch (e) {
    throw classify(e);
  }
}

/** Appel d'une fonction SQL renvoyant un jsonb unique. */
export async function dbJson<T>(ctx: DbContext, fn: string, params: unknown[] = []): Promise<T> {
  if (!/^app\.[a-z_]+$/.test(fn)) throw new Error("Nom de fonction invalide");
  const placeholders = params.map((_, i) => `$${i + 1}`).join(", ");
  const rows = await dbQuery<{ r: T }>(ctx, `select ${fn}(${placeholders}) as r`, params);
  return rows[0]?.r as T;
}

/** Appel d'une fonction SQL renvoyant une table. */
export async function dbRows<T>(ctx: DbContext, fn: string, params: unknown[] = []): Promise<T[]> {
  if (!/^app\.[a-z_]+$/.test(fn)) throw new Error("Nom de fonction invalide");
  const placeholders = params.map((_, i) => `$${i + 1}`).join(", ");
  return dbQuery<T>(ctx, `select * from ${fn}(${placeholders})`, params);
}
