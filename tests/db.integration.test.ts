/**
 * Tests d'intégration sur un VRAI PostgreSQL (16+), base jetable.
 * Lancement : TEST_DATABASE_URL=postgresql://neondb_owner@localhost:5433/postgres npm test
 * (l'utilisateur doit pouvoir créer des bases). Ignorés sans TEST_DATABASE_URL.
 *
 * Vérifie : script de migration (installation neuve, relance, mise à niveau
 * d'une base installée avec l'ancien fichier SQL, migration modifiée refusée),
 * concordance Drizzle ⇄ SQL ⇄ attentes de Better Auth, lecture/écriture des
 * tables Better Auth via Drizzle, et contrôle 2FA admin de bout en bout via dbQuery.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import pg from "pg";

const ADMIN_URL = process.env.TEST_DATABASE_URL;
const ROOT = path.resolve(__dirname, "..");
const DB_NAMES = ["fp_it_fresh", "fp_it_legacy"];

function urlFor(db: string): string {
  const u = new URL(ADMIN_URL!);
  u.pathname = `/${db}`;
  return u.toString();
}

async function adminQuery(sql: string) {
  const c = new pg.Client({ connectionString: ADMIN_URL });
  await c.connect();
  try {
    return await c.query(sql);
  } finally {
    await c.end();
  }
}

function migrate(db: string, dir?: string) {
  return spawnSync(process.execPath, [path.join(ROOT, "scripts/migrate.mjs")], {
    env: { ...process.env, DATABASE_URL: urlFor(db), DATABASE_URL_UNPOOLED: "", ...(dir ? { MIGRATIONS_DIR: dir } : {}) },
    encoding: "utf8",
  });
}

describe("Base de données (PostgreSQL réel)", { skip: !ADMIN_URL && "TEST_DATABASE_URL absente" }, () => {
  before(async () => {
    for (const d of DB_NAMES) await adminQuery(`drop database if exists ${d}`);
    for (const d of DB_NAMES) await adminQuery(`create database ${d}`);
  });
  after(async () => {
    const { pool } = await import("../src/db");
    await pool.end().catch(() => undefined);
    for (const d of DB_NAMES) await adminQuery(`drop database if exists ${d} with (force)`).catch(() => undefined);
  });

  it("installation neuve : les 6 migrations s'appliquent, puis « déjà à jour »", () => {
    const first = migrate("fp_it_fresh");
    assert.equal(first.status, 0, first.stderr);
    for (const f of ["0001_schema.sql", "0005_media_and_auth_security.sql", "0006_better_auth.sql"]) {
      assert.match(first.stdout, new RegExp(`migration appliquée : ${f}`));
    }
    const again = migrate("fp_it_fresh");
    assert.equal(again.status, 0, again.stderr);
    assert.match(again.stdout, /Base déjà à jour/);
  });

  it("une migration déjà appliquée puis modifiée bloque le déploiement", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "fp-mig-"));
    cpSync(path.join(ROOT, "db/migrations"), dir, { recursive: true });
    const f = path.join(dir, "0006_better_auth.sql");
    writeFileSync(f, readFileSync(f, "utf8") + "\n-- modification\n");
    const r = migrate("fp_it_fresh", dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /modifiée après avoir été appliquée/);
  });

  it("mise à niveau d'une base installée avec l'ancien facturepro_neon_setup.sql (0001-0005)", () => {
    const sql = readFileSync(path.join(ROOT, "db/facturepro_neon_setup.sql"), "utf8");
    assert.ok(!sql.includes("0006_better_auth"), "l'ancien fichier ne contient pas 0006");
    execFileSync("psql", [urlFor("fp_it_legacy"), "-X", "-q", "-v", "ON_ERROR_STOP=1"], { input: sql });
    const r = migrate("fp_it_legacy");
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /0006_better_auth\.sql/);
  });

  it("Drizzle ⇄ SQL : mêmes colonnes, nullabilité et valeurs par défaut", async () => {
    const { getTableColumns, getTableName } = await import("drizzle-orm");
    const { authTables } = await import("../src/db/schema");
    const c = new pg.Client({ connectionString: urlFor("fp_it_fresh") });
    await c.connect();
    try {
      for (const table of Object.values(authTables)) {
        const name = getTableName(table);
        const { rows } = await c.query(
          `select column_name, is_nullable, column_default is not null as has_default, data_type
             from information_schema.columns where table_schema = 'auth' and table_name = $1`, [name]);
        const db = new Map(rows.map((r) => [r.column_name, r]));
        const cols = Object.values(getTableColumns(table));
        assert.equal(cols.length, rows.length, `${name} : nombre de colonnes`);
        for (const col of cols) {
          const r = db.get(col.name);
          assert.ok(r, `${name}.${col.name} absente en base`);
          assert.equal(r.is_nullable === "NO", col.notNull, `${name}.${col.name} : nullabilité`);
          if (col.hasDefault && !col.onUpdateFn) assert.equal(r.has_default, true, `${name}.${col.name} : défaut`);
          const types: Record<string, string> = { PgText: "text", PgBoolean: "boolean", PgInteger: "integer", PgBigInt53: "bigint", PgTimestamp: "timestamp with time zone" };
          const expected = types[String(col.columnType)];
          assert.equal(r.data_type, expected, `${name}.${col.name} : type`);
        }
      }
    } finally {
      await c.end();
    }
  });

  it("Better Auth (code officiel 1.7.29) ne signale aucun écart avec le schéma Drizzle", async (t) => {
    let check: { diffSchema: (...args: unknown[]) => unknown; getExpectedSchema: (...args: unknown[]) => unknown; twoFactorSchema: unknown };
    try {
      check = await import("better-auth-schema-check" as string);
    } catch {
      t.skip("vérificateur Better Auth non disponible dans cet environnement");
      return;
    }
    const { getTableColumns, is, Table } = await import("drizzle-orm");
    const { authTables } = await import("../src/db/schema");
    const introspected = Object.entries(authTables).map(([name, table]) => ({
      name,
      columns: Object.entries(getTableColumns(table as InstanceType<typeof Table>)).map(([key, col]) => ({
        name: key, nullable: !col.notNull, hasDefault: col.hasDefault,
      })),
    }));
    assert.ok(Object.values(authTables).every((t2) => is(t2, Table)));
    const expected = check.getExpectedSchema({
      plugins: [{ id: "two-factor", schema: check.twoFactorSchema }],
      rateLimit: { storage: "database" },
      session: { additionalFields: { mfaVerifiedAt: { type: "date", required: false, input: false } } },
    });
    const findings = check.diffSchema(expected, introspected);
    assert.deepEqual(findings, []);
    // Contre-épreuve : le vérificateur détecte bien une colonne manquante.
    const broken = introspected.map((t2) => t2.name === "session"
      ? { ...t2, columns: t2.columns.filter((c) => c.name !== "mfaVerifiedAt") } : t2);
    assert.ok(check.diffSchema(expected, broken).length > 0, "le vérificateur doit signaler l'écart");
  });

  it("Drizzle écrit et relit les tables Better Auth (comme l'adaptateur)", async () => {
    process.env.DATABASE_URL = urlFor("fp_it_fresh");
    const { db } = await import("../src/db");
    const { user, session, account, twoFactor, rateLimit } = await import("../src/db/schema");
    const { eq } = await import("drizzle-orm");
    await db.insert(user).values({ id: "ba-u1", name: "Afi", email: "afi@example.tg" });
    await db.insert(account).values({ id: "acc1", accountId: "ba-u1", providerId: "credential", userId: "ba-u1", password: "hash" });
    await db.insert(session).values({ id: "ses1", token: "tok1", userId: "ba-u1", expiresAt: new Date(Date.now() + 86400_000) });
    await db.insert(twoFactor).values({ id: "tf1", secret: "s", backupCodes: "b", userId: "ba-u1", verified: false });
    await db.insert(rateLimit).values({ id: "rl1", key: "127.0.0.1/sign-in/social", count: 1, lastRequest: Date.now() });
    const [u] = await db.select().from(user).where(eq(user.id, "ba-u1"));
    assert.equal(u.emailVerified, false);
    assert.equal(u.twoFactorEnabled, false);
    assert.ok(u.createdAt instanceof Date);
    const [s] = await db.select().from(session).where(eq(session.token, "tok1"));
    assert.equal(s.mfaVerifiedAt, null);
    await assert.rejects(db.insert(user).values({ id: "ba-u2", name: "X", email: "afi@example.tg" }),
      (e: { cause?: { code?: string } }) => e.cause?.code === "23505"); // e-mail unique
    await db.delete(user).where(eq(user.id, "ba-u1")); // cascade
    assert.equal((await db.select().from(session)).length, 0);
  });

  it("2FA admin de bout en bout via dbQuery : session Better Auth vérifiée par la base", async () => {
    process.env.DATABASE_URL = urlFor("fp_it_fresh");
    const { dbJson, DbError } = await import("../src/lib/db/server");
    const { pool } = await import("../src/db");
    await pool.query(`select app.ensure_user('adm', 'adm@facturepro.tg', 'Admin')`);
    await pool.query(`select app.bootstrap_first_admin('adm@facturepro.tg')`);
    await pool.query(`insert into auth."user" (id, name, email, two_factor_enabled) values ('adm', 'Admin', 'adm@facturepro.tg', true)`);
    await pool.query(`insert into auth.session (id, token, user_id, expires_at) values ('s-adm', 't-adm', 'adm', now() + interval '1 day')`);

    await assert.rejects(dbJson({ userId: "adm", sessionId: "s-adm" }, "app.admin_dashboard"),
      (e: unknown) => e instanceof DbError && e.kind === "mfa");
    // Ce que fait verifyTotpAndMark() après un code valide :
    await pool.query(`update auth.session set mfa_verified_at = now() where token = 't-adm' and user_id = 'adm'`);
    const dash = await dbJson<{ users_total: number }>({ userId: "adm", sessionId: "s-adm" }, "app.admin_dashboard");
    assert.equal(dash.users_total, 1);
    // Identité forgée : session d'un autre utilisateur ou absente
    await assert.rejects(dbJson({ userId: "adm", sessionId: null }, "app.admin_dashboard"), /MFA_REQUIRED/);
    // set_config est local à la transaction : rien ne fuit vers la requête suivante du pool
    const { rows } = await pool.query(`select current_setting('app.session_id', true) as s, current_setting('app.user_id', true) as u`);
    assert.ok(!rows[0].s && !rows[0].u, JSON.stringify(rows[0]));
  });
});
