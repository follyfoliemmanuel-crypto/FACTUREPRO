import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit sert ici à EXPLORER la base (`npm run db:studio`).
 * Les migrations restent les fichiers SQL de db/migrations (appliqués par
 * scripts/migrate.mjs à chaque build) : n'utilisez pas `drizzle-kit push`,
 * qui pourrait proposer de supprimer les tables du schéma `app`.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  schemaFilter: ["auth"],
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL! },
});
