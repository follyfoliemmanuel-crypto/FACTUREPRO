#!/usr/bin/env node
/**
 * Applique db/migrations/*.sql dans l'ordre, une seule fois chacune.
 * Lancé automatiquement par `npm run build` (donc à chaque déploiement Vercel),
 * ou à la main : `npm run db:migrate`.
 *
 *  - Chaque fichier s'exécute dans une transaction : en cas d'erreur, rien n'est
 *    appliqué et le déploiement s'arrête (la version en ligne reste intacte).
 *  - Un verrou empêche deux déploiements simultanés de migrer en même temps.
 *  - Suivi dans public.fp_migrations (nom + empreinte SHA-256).
 *    Les migrations sont idempotentes (create … if not exists).
 *  - Ne supprime jamais rien. Une migration déjà appliquée puis modifiée
 *    bloque le déploiement (créez plutôt une nouvelle migration).
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = process.env.MIGRATIONS_DIR ?? path.join(here, "..", "db", "migrations");
function databaseUrl(unpooled = false) {
  const e = process.env;
  const direct = unpooled ? (e.DATABASE_URL_UNPOOLED || e.POSTGRES_URL_NON_POOLING) : undefined;
  if (direct) return direct;
  if (e.DATABASE_URL || e.POSTGRES_URL) return e.DATABASE_URL || e.POSTGRES_URL;
  // Intégration Vercel avec un préfixe personnalisé (ex. STORAGE_DATABASE_URL)
  const key = Object.keys(e).find((k) => k.endsWith(unpooled ? "_DATABASE_URL_UNPOOLED" : "_DATABASE_URL"))
    || Object.keys(e).find((k) => k.endsWith("_DATABASE_URL"));
  return key ? e[key] : undefined;
}
const url = databaseUrl(true);

if (!url) {
  if (process.env.VERCEL_ENV === "production") {
    console.error("✖ DATABASE_URL manquante en production : ajoutez Neon depuis Vercel → Storage.");
    process.exit(1);
  }
  console.warn("⚠ DATABASE_URL absente : migrations ignorées (build local sans base).");
  process.exit(0);
}

const files = (await readdir(dir)).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
const client = new pg.Client({ connectionString: url });
await client.connect();
let applied = 0;
try {
  await client.query("select pg_advisory_lock(hashtext('fp:migrations'))");
  await client.query(`create table if not exists public.fp_migrations (
    name text primary key, sha256 text not null, applied_at timestamptz not null default now())`);
  const { rows } = await client.query("select name, sha256 from public.fp_migrations");
  const done = new Map(rows.map((r) => [r.name, r.sha256]));

  for (const f of files) {
    const sql = await readFile(path.join(dir, f), "utf8");
    const sha = createHash("sha256").update(sql).digest("hex");
    if (done.has(f)) {
      if (done.get(f) !== sha) {
        throw new Error(`${f} a été modifiée après avoir été appliquée. Créez une nouvelle migration à la place.`);
      }
      continue;
    }
    try {
      await client.query("begin");
      await client.query(sql);
      await client.query("insert into public.fp_migrations (name, sha256) values ($1, $2)", [f, sha]);
      await client.query("commit");
    } catch (e) {
      await client.query("rollback").catch(() => {});
      throw new Error(`${f} : ${e.message}`);
    }
    applied++;
    console.log(`✔ migration appliquée : ${f}`);
  }
  console.log(applied ? `Base à jour (${applied} migration(s) appliquée(s)).` : "Base déjà à jour.");
} catch (e) {
  console.error(`✖ Migration en échec — ${e.message}`);
  process.exitCode = 1;
} finally {
  await client.query("select pg_advisory_unlock(hashtext('fp:migrations'))").catch(() => {});
  await client.end();
}
