import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/**
 * Connexion unique à Neon (serveur uniquement).
 *
 * DATABASE_URL est créée automatiquement par l'intégration Neon de Vercel
 * (Vercel → Storage → Neon). Un seul pool par instance, réutilisé entre les
 * requêtes (Vercel Fluid compute) et entre les rechargements en développement.
 * `new Pool()` n'ouvre aucune connexion : `next build` n'a pas besoin de la base.
 */
/** DATABASE_URL, ou la variante créée par l'intégration Vercel (POSTGRES_URL, préfixe perso). */
export function databaseUrl(): string | undefined {
  const e = process.env;
  if (e.DATABASE_URL || e.POSTGRES_URL) return e.DATABASE_URL || e.POSTGRES_URL;
  const key = Object.keys(e).find((k) => k.endsWith("_DATABASE_URL"));
  return key ? e[key] : undefined;
}

const globalForDb = globalThis as unknown as { facturePool?: Pool };

export const pool: Pool = (globalForDb.facturePool ??= new Pool({
  connectionString: databaseUrl(),
  max: 5,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 10_000,
}));

// Neon ferme les connexions inactives (mise en veille) : sans ce gestionnaire,
// l'erreur émise par une connexion au repos ferait planter le processus.
if (!pool.listenerCount("error")) {
  pool.on("error", (err) => console.warn("[db] connexion inactive fermée :", err.message));
}

export function assertDatabaseConfigured(): void {
  if (!databaseUrl()) {
    throw new Error("DATABASE_URL manquante : ajoutez Neon depuis Vercel → Storage, ou renseignez .env.local.");
  }
}

/** Drizzle : utilisé par Better Auth et pour les requêtes typées. */
export const db = drizzle({ client: pool, schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
