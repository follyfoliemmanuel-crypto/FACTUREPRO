import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { authTables } from "./schema";

/**
 * Connexion unique à Neon (serveur uniquement).
 *
 * DATABASE_URL est créée automatiquement par l'intégration Neon de Vercel
 * (Vercel → Storage → Neon). Un seul pool par instance, réutilisé entre les
 * requêtes (Vercel Fluid compute) et entre les rechargements en développement.
 * `new Pool()` n'ouvre aucune connexion : `next build` n'a pas besoin de la base.
 */
const globalForDb = globalThis as unknown as { facturePool?: Pool };

export const pool: Pool = (globalForDb.facturePool ??= new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 10_000,
}));

export function assertDatabaseConfigured(): void {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL manquante : ajoutez Neon depuis Vercel → Storage, ou renseignez .env.local.");
  }
}

/** Drizzle : utilisé par Better Auth et pour les requêtes typées. */
export const db = drizzle({ client: pool, schema: authTables });
