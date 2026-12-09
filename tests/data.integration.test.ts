/**
 * Couche métier sur un VRAI PostgreSQL (base jetable).
 * TEST_DATABASE_URL=postgresql://user@localhost:5432/postgres npm test
 * Ignoré sans TEST_DATABASE_URL.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import pg from "pg";

const ADMIN_URL = process.env.TEST_DATABASE_URL;
const ROOT = path.resolve(__dirname, "..");
const DB = "fp_v1_it";

function urlFor(db: string) {
  const u = new URL(ADMIN_URL!);
  u.pathname = `/${db}`;
  return u.toString();
}
async function admin(sql: string) {
  const c = new pg.Client({ connectionString: ADMIN_URL });
  await c.connect();
  try {
    return await c.query(sql);
  } finally {
    await c.end();
  }
}
const migrate = () =>
  spawnSync(process.execPath, [path.join(ROOT, "scripts/migrate.mjs")], {
    env: { ...process.env, DATABASE_URL: urlFor(DB), DATABASE_URL_UNPOOLED: "" },
    encoding: "utf8",
  });

describe("FACTURE PRO v1 — base réelle", { skip: !ADMIN_URL && "TEST_DATABASE_URL absente" }, () => {
  // Modules chargés après la création de la base (ils lisent DATABASE_URL à l'import).
  let m: {
    db: typeof import("../src/db");
    schema: typeof import("../src/db/schema");
    profile: typeof import("../src/lib/data/profile");
    clients: typeof import("../src/lib/data/clients");
    docs: typeof import("../src/lib/data/documents");
    sub: typeof import("../src/lib/data/subscription");
    adm: typeof import("../src/lib/data/admin");
  };
  const q = async (sql: string, params: unknown[] = []) => (await m.db.pool.query(sql, params)).rows;
  const newUser = async (id: string, email = `${id}@example.tg`) => {
    await q(`insert into auth."user" (id, name, email) values ($1, $1, $2)`, [id, email]);
    return m.profile.ensureProfile(id);
  };

  before(async () => {
    await admin(`drop database if exists ${DB} with (force)`);
    await admin(`create database ${DB}`);
    process.env.DATABASE_URL = urlFor(DB);
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";
    m = {
      db: await import("../src/db"),
      schema: await import("../src/db/schema"),
      profile: await import("../src/lib/data/profile"),
      clients: await import("../src/lib/data/clients"),
      docs: await import("../src/lib/data/documents"),
      sub: await import("../src/lib/data/subscription"),
      adm: await import("../src/lib/data/admin"),
    };
  });
  after(async () => {
    await m?.db.pool.end().catch(() => undefined);
    await admin(`drop database if exists ${DB} with (force)`).catch(() => undefined);
  });

  describe("Migration", () => {
    it("s'applique sur une base vide, puis « déjà à jour »", () => {
      const r1 = migrate();
      assert.equal(r1.status, 0, r1.stderr);
      assert.match(r1.stdout, /migration appliquée : 0001_init\.sql/);
      const r2 = migrate();
      assert.equal(r2.status, 0, r2.stderr);
      assert.match(r2.stdout, /Base déjà à jour/);
    });

    it("le SQL rejoué à la main ne casse rien (idempotent)", async () => {
      const { readFileSync } = await import("node:fs");
      await q(readFileSync(path.join(ROOT, "db/migrations/0001_init.sql"), "utf8"));
    });

    it("Drizzle ⇄ SQL : mêmes colonnes, types, nullabilité, défauts (auth + fp)", async () => {
      const { getTableColumns, getTableName, is } = await import("drizzle-orm");
      const { PgTable, getTableConfig } = await import("drizzle-orm/pg-core");
      const types: Record<string, string> = {
        PgText: "text", PgBoolean: "boolean", PgInteger: "integer", PgBigInt53: "bigint",
        PgTimestamp: "timestamp with time zone", PgUUID: "uuid", PgJsonb: "jsonb", PgDateString: "date", PgBigSerial53: "bigint",
      };
      let checked = 0;
      for (const table of Object.values(m.schema)) {
        if (!is(table, PgTable)) continue;
        const { schema } = getTableConfig(table);
        const name = getTableName(table);
        const rows = await q(
          `select column_name, is_nullable, column_default is not null as has_default, data_type
             from information_schema.columns where table_schema = $1 and table_name = $2`, [schema, name]);
        const db = new Map(rows.map((r) => [r.column_name, r]));
        const cols = Object.values(getTableColumns(table));
        assert.equal(cols.length, rows.length, `${schema}.${name} : nombre de colonnes`);
        for (const col of cols) {
          const r = db.get(col.name);
          assert.ok(r, `${schema}.${name}.${col.name} absente en base`);
          assert.equal(r.is_nullable === "NO", col.notNull, `${name}.${col.name} : nullabilité`);
          if (col.hasDefault && !col.onUpdateFn) assert.equal(r.has_default, true, `${name}.${col.name} : défaut`);
          assert.equal(r.data_type, types[String(col.columnType)], `${name}.${col.name} : type`);
        }
        checked++;
      }
      assert.equal(checked, 12);
    });

    it("Better Auth 1.7.29 (code officiel) valide le schéma Drizzle", async (t) => {
      let check: { diffSchema: (...args: unknown[]) => unknown; getExpectedSchema: (...args: unknown[]) => unknown; twoFactorSchema: unknown };
      try {
        check = await import("better-auth-schema-check" as string);
      } catch {
        t.skip("vérificateur Better Auth absent de cet environnement");
        return;
      }
      const { getTableColumns } = await import("drizzle-orm");
      const { authTables } = m.schema;
      const introspected = Object.entries(authTables).map(([name, table]) => ({
        name,
        columns: Object.entries(getTableColumns(table)).map(([key, col]) => ({ name: key, nullable: !col.notNull, hasDefault: col.hasDefault })),
      }));
      const expected = check.getExpectedSchema({
        plugins: [{ id: "two-factor", schema: check.twoFactorSchema }],
        rateLimit: { storage: "database" },
        session: { additionalFields: { mfaVerifiedAt: { type: "date", required: false, input: false } } },
      });
      assert.deepEqual(check.diffSchema(expected, introspected), []);
    });
  });

  describe("Profil et entreprise", () => {
    it("profil créé une seule fois, sans accès tant qu'il n'y a pas d'abonnement", async () => {
      const p = await newUser("u1");
      assert.equal(p.role, "user");
      assert.equal(m.profile.hasAccess(p), false);
      const again = await m.profile.ensureProfile("u1");
      assert.equal(again.createdAt.getTime(), p.createdAt.getTime());
    });

    it("entreprise : validation serveur et numéros normalisés", async () => {
      const bad = await m.profile.saveCompany("u1", { name: "", phone: "123" });
      assert.equal(bad.ok, false);
      const ok = await m.profile.saveCompany("u1", { name: "Menuiserie Akpéné", phone: "+228 90 12 34 56", floozNumber: "96 00 00 00", city: "" });
      assert.deepEqual(ok, { ok: true });
      const c = m.profile.companyOf(await m.profile.ensureProfile("u1"));
      assert.equal(c.phone, "90123456");
      assert.equal(c.floozNumber, "96000000");
      assert.equal(c.city, "Lomé");
      assert.equal(c.logoUrl, null);
    });

    it("design : valeurs invalides remplacées, logo : l'ancien est rendu pour suppression", async () => {
      await m.profile.saveBrand("u1", { activeStyle: "<script>", manual: { primary: "javascript:alert(1)" } });
      const b = m.profile.brandOf(await m.profile.ensureProfile("u1"));
      assert.ok(!JSON.stringify(b).includes("script"));
      assert.equal(await m.profile.setLogo("u1", "facture-pro/users/u1/logos/aaaaaaaa1", 3), null);
      assert.equal(await m.profile.setLogo("u1", "facture-pro/users/u1/logos/bbbbbbbb2", 4), "facture-pro/users/u1/logos/aaaaaaaa1");
      const c = m.profile.companyOf(await m.profile.ensureProfile("u1"));
      assert.match(c.logoUrl!, /^https:\/\/res\.cloudinary\.com\/demo-cloud\/image\/upload\/f_png.*\/v4\/facture-pro\/users\/u1\/logos\/bbbbbbbb2$/);
    });
  });

  describe("Clients", () => {
    it("ajout, modification, isolement entre comptes, suppression", async () => {
      await newUser("u2");
      const bad = await m.clients.saveClient("u1", { name: "", phone: "12" });
      assert.equal(bad.ok, false);
      const r = await m.clients.saveClient("u1", { name: "Kodjo", phone: "90 11 22 33" });
      assert.ok(r.ok);
      const id = r.ok ? r.client.id : "";
      assert.equal(r.ok && r.client.phone, "90112233");
      const stolen = await m.clients.saveClient("u2", { id, name: "Piraté" });
      assert.equal(stolen.ok, false);
      assert.equal(await m.clients.deleteClient("u2", id), false);
      const upd = await m.clients.saveClient("u1", { id, name: "Kodjo A." });
      assert.ok(upd.ok && upd.client.name === "Kodjo A.");
      assert.equal((await m.clients.listClients("u1")).length, 1);
      assert.equal((await m.clients.listClients("u2")).length, 0);
      assert.equal(await m.clients.saveClient("u1", { id: "pas-un-uuid", name: "x" }).then((x) => x.ok), false);
    });
  });

  describe("Documents", () => {
    const base = {
      type: "devis",
      date: "2026-12-04",
      client: { name: "Ama", phone: "+22890000000", neighborhood: "Bè" },
      items: [{ id: "a", description: "Table", quantity: 2, unitPrice: 15000 }, { id: "b", description: "", quantity: 0, unitPrice: 0 }],
      discount: 1000,
      notes: "",
    };

    it("numérotation DEV-001, DEV-002, FAC-001 ; montants recalculés par le serveur", async () => {
      const a = await m.docs.saveDocument("u1", { ...base, total: 1 } as never);
      const b = await m.docs.saveDocument("u1", base);
      const f = await m.docs.saveDocument("u1", { ...base, type: "facture" });
      assert.deepEqual([a.ok && a.numero, b.ok && b.numero, f.ok && f.numero], ["DEV-001", "DEV-002", "FAC-001"]);
      const d = await m.docs.getDocument("u1", a.ok ? a.id : "");
      assert.equal(d?.total, 29000);
      assert.equal(d?.items.length, 1, "lignes vides retirées");
      assert.equal(d?.client.phone, "90000000");
    });

    it("20 enregistrements simultanés : 20 numéros distincts et consécutifs", async () => {
      const res = await Promise.all(Array.from({ length: 20 }, () => m.docs.saveDocument("u2", base)));
      const nums = res.map((r) => (r.ok ? r.numero : "ERR")).sort();
      assert.deepEqual(nums, Array.from({ length: 20 }, (_, i) => `DEV-${String(i + 1).padStart(3, "0")}`));
    });

    it("refuse un document invalide et ne consomme pas de numéro", async () => {
      const r = await m.docs.saveDocument("u1", { ...base, client: { name: "" }, items: [], discount: 999999 });
      assert.equal(r.ok, false);
      assert.ok(!r.ok && r.errors?.["client.name"] && r.errors?.items);
      const next = await m.docs.saveDocument("u1", base);
      assert.equal(next.ok && next.numero, "DEV-003");
      const t = await m.docs.saveDocument("u1", { ...base, type: "avoir" });
      assert.equal(t.ok, false);
    });

    it("modification : type et numéro inchangés ; un autre compte ne peut ni lire ni modifier", async () => {
      const [first] = (await m.docs.listDocuments("u1", { type: "facture" }));
      const r = await m.docs.saveDocument("u1", { ...base, id: first.id, type: "devis", discount: 0 });
      assert.ok(r.ok && r.numero === "FAC-001");
      const d = await m.docs.getDocument("u1", first.id);
      assert.equal(d?.type, "facture");
      assert.equal(d?.total, 30000);
      assert.equal(await m.docs.getDocument("u2", first.id), null);
      assert.equal((await m.docs.saveDocument("u2", { ...base, id: first.id })).ok, false);
      assert.equal(await m.docs.deleteDocument("u2", first.id), false);
    });

    it("statuts selon le type, statistiques, suppression", async () => {
      const [fac] = await m.docs.listDocuments("u1", { type: "facture" });
      const [dev] = await m.docs.listDocuments("u1", { type: "devis" });
      assert.equal(await m.docs.setDocumentStatus("u1", fac.id, "accepte"), false);
      assert.equal(await m.docs.setDocumentStatus("u1", dev.id, "paye"), false);
      assert.equal(await m.docs.setDocumentStatus("u1", fac.id, "paye"), true);
      assert.equal(await m.docs.setDocumentStatus("u2", fac.id, "annule"), false);
      const s = await m.docs.documentStats("u1");
      assert.deepEqual(s, { devis: 3, factures: 1, paid: 30000, unpaid: 0 });
      assert.equal(await m.docs.deleteDocument("u1", dev.id), true);
      assert.equal((await m.docs.listDocuments("u1")).length, 3);
    });

    it("le client choisi doit appartenir au compte", async () => {
      const [c] = await m.clients.listClients("u1");
      const r = await m.docs.saveDocument("u2", { ...base, clientId: c.id });
      const d = await m.docs.getDocument("u2", r.ok ? r.id : "");
      assert.equal(d?.clientId, null);
      const mine = await m.docs.saveDocument("u1", { ...base, clientId: c.id });
      assert.equal((await m.docs.getDocument("u1", mine.ok ? mine.id : ""))?.clientId, c.id);
    });
  });

  describe("Abonnement : codes et paiements", () => {
    it("code : format, usage unique, +30 jours, essais limités", async () => {
      await m.db.pool.query(`update fp.profiles set role = 'admin' where user_id = 'u1'`);
      const gen = await m.adm.createCodes("u1", 3, "lot test");
      assert.ok(gen.ok);
      const codes = gen.ok ? gen.codes : [];
      assert.equal(codes.length, 3);
      assert.match(codes[0], /^FP-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
      const stored = await q(`select code_hash, hint from fp.activation_codes`);
      assert.ok(stored.every((r) => r.code_hash.length === 64 && !codes.includes(r.code_hash)), "seule l'empreinte est stockée");

      await newUser("u3");
      const ok = await m.sub.redeemCode("u3", codes[0].toLowerCase().replace(/-/g, " "));
      assert.ok(ok.ok);
      const days = ok.ok ? (ok.endsAt.getTime() - Date.now()) / 86400_000 : 0;
      assert.ok(days > 29.9 && days <= 30, String(days));
      assert.equal(m.profile.hasAccess(await m.profile.ensureProfile("u3")), true);
      const reuse = await m.sub.redeemCode("u2", codes[0]);
      assert.equal(reuse.ok, false);
      // 2e code : prolonge à partir de la fin actuelle
      const ok2 = await m.sub.redeemCode("u3", codes[1]);
      const days2 = ok2.ok ? (ok2.endsAt.getTime() - Date.now()) / 86400_000 : 0;
      assert.ok(days2 > 59.9 && days2 <= 60, String(days2));
      // 5 échecs → blocage, même avec un bon code
      for (let i = 0; i < 4; i++) await m.sub.redeemCode("u2", "FP-AAAA-AAAA-AAAA");
      const blocked = await m.sub.redeemCode("u2", codes[2]);
      assert.equal(blocked.ok, false);
      assert.match(!blocked.ok ? blocked.error : "", /Trop d'essais/);
    });

    it("deux utilisations simultanées du même code : une seule réussit", async () => {
      const gen = await m.adm.createCodes("u1", 1);
      const code = gen.ok ? gen.codes[0] : "";
      await newUser("u4");
      await newUser("u5");
      const res = await Promise.all([m.sub.redeemCode("u4", code), m.sub.redeemCode("u5", code)]);
      assert.equal(res.filter((r) => r.ok).length, 1);
    });

    it("paiement déclaré : validations, référence unique, 3 en attente maximum", async () => {
      assert.equal((await m.sub.declarePayment("u2", { method: "orange", phone: "90000000", reference: "ABCD1234" })).ok, false);
      assert.equal((await m.sub.declarePayment("u2", { method: "flooz", phone: "123", reference: "ABCD1234" })).ok, false);
      assert.equal((await m.sub.declarePayment("u2", { method: "flooz", phone: "96000000", reference: "x" })).ok, false);
      assert.deepEqual(await m.sub.declarePayment("u2", { method: "flooz", phone: "96 00 00 00", reference: "tx 123 456" }), { ok: true });
      const dup = await m.sub.declarePayment("u4", { method: "flooz", phone: "96000001", reference: "TX123456" });
      assert.match(!dup.ok ? dup.error : "", /déjà été déclarée/);
      await m.sub.declarePayment("u2", { method: "tmoney", phone: "90000000", reference: "REF00002" });
      await m.sub.declarePayment("u2", { method: "tmoney", phone: "90000000", reference: "REF00003" });
      const fourth = await m.sub.declarePayment("u2", { method: "tmoney", phone: "90000000", reference: "REF00004" });
      assert.equal(fourth.ok, false);
      const mine = await m.sub.myPayments("u2");
      assert.equal(mine.length, 3);
      assert.equal(mine[0].amount, 2000);
    });
  });

  describe("Administration", () => {
    it("valider un paiement active 30 jours ; impossible de le traiter deux fois", async () => {
      const [p] = await m.adm.listPayments("pending");
      const before = await m.profile.ensureProfile(p.userId);
      assert.equal(m.profile.hasAccess(before), false);
      const r = await m.adm.reviewPayment("u1", p.id, "approved");
      assert.ok(r.ok, JSON.stringify(r));
      assert.equal(m.profile.hasAccess(await m.profile.ensureProfile(p.userId)), true);
      const again = await m.adm.reviewPayment("u1", p.id, "rejected");
      assert.equal(again.ok, false);
      const twice = await Promise.all((await m.adm.listPayments("pending")).slice(0, 1).flatMap((x) => [
        m.adm.reviewPayment("u1", x.id, "approved"), m.adm.reviewPayment("u1", x.id, "approved"),
      ]));
      assert.equal(twice.filter((x) => x.ok).length, 1, "double validation simultanée");
      const rej = await m.adm.listPayments("pending");
      assert.ok((await m.adm.reviewPayment("u1", rej[0].id, "rejected", "Référence inconnue")).ok);
      assert.equal((await m.adm.reviewPayment("u1", "pas-un-uuid", "approved")).ok, false);
    });

    it("comptes : désactivation (sessions supprimées), pas sur soi ni sur un admin", async () => {
      await q(`insert into auth.session (id, token, user_id, expires_at) values ('s-u2', 't-u2', 'u2', now() + interval '1 day')`);
      assert.equal((await m.adm.setUserStatus("u1", "u1", "disabled")).ok, false);
      await q(`update fp.profiles set role = 'admin' where user_id = 'u5'`);
      assert.equal((await m.adm.setUserStatus("u1", "u5", "disabled")).ok, false);
      assert.ok((await m.adm.setUserStatus("u1", "u2", "disabled")).ok);
      assert.equal((await q(`select count(*)::int as n from auth.session where user_id = 'u2'`))[0].n, 0);
      const p = await m.profile.ensureProfile("u2");
      assert.equal(m.profile.hasAccess(p), false, "compte désactivé = aucun accès, même abonné");
      assert.ok((await m.adm.setUserStatus("u1", "u2", "active")).ok);
    });

    it("abonnement manuel, arrêt, codes révoqués, statistiques, recherche, journal", async () => {
      assert.ok((await m.adm.grantMonth("u1", "u4")).ok);
      assert.ok((await m.adm.endSubscription("u1", "u4")).ok);
      assert.equal((await m.adm.endSubscription("u1", "u4")).ok, false);
      const gen = await m.adm.createCodes("u1", 1);
      assert.equal((await m.adm.createCodes("u1", 51)).ok, false);
      const codes = await m.adm.listCodes();
      const active = codes.find((c) => c.status === "active")!;
      assert.ok((await m.adm.revokeCode("u1", active.id)).ok);
      assert.equal((await m.adm.revokeCode("u1", active.id)).ok, false);
      const revokedCode = gen.ok ? gen.codes[0] : "";
      if (active.hint === revokedCode.slice(-4)) assert.equal((await m.sub.redeemCode("u4", revokedCode)).ok, false);
      const s = await m.adm.adminStats();
      assert.equal(s.users, 5);
      assert.equal(s.revenueTotal, 4000);
      const found = await m.adm.listUsers("u3@");
      assert.deepEqual(found.map((u) => u.id), ["u3"]);
      assert.equal((await m.adm.listUsers("%")).length, 0, "les jokers SQL sont échappés");
      const actions = new Set((await m.adm.listAudit()).map((a) => a.action));
      for (const a of ["payment.approved", "payment.rejected", "user.disabled", "codes.created", "code.redeemed", "code.failed", "subscription.granted", "code.revoked"]) {
        assert.ok(actions.has(a), `journal : ${a}`);
      }
    });
  });

  describe("Script propriétaire", () => {
    it("promote / revoke / reset-2fa", async () => {
      const run = (...args: string[]) => spawnSync(process.execPath, [path.join(ROOT, "scripts/admin.mjs"), ...args], {
        env: { ...process.env, DATABASE_URL: urlFor(DB), DATABASE_URL_UNPOOLED: "" }, encoding: "utf8" });
      assert.equal(run("promote", "inconnu@example.tg").status, 1);
      const r = run("promote", "U3@example.tg");
      assert.equal(r.status, 0, r.stderr);
      assert.equal((await q(`select role from fp.profiles where user_id = 'u3'`))[0].role, "admin");
      await q(`update auth."user" set two_factor_enabled = true where id = 'u3'`);
      await q(`insert into auth.two_factor (id, secret, backup_codes, user_id) values ('tf3', 's', 'b', 'u3')`);
      assert.equal(run("reset-2fa", "u3@example.tg").status, 0);
      assert.equal((await q(`select count(*)::int n from auth.two_factor where user_id = 'u3'`))[0].n, 0);
      assert.equal(run("revoke", "u3@example.tg").status, 0);
      assert.equal((await q(`select role from fp.profiles where user_id = 'u3'`))[0].role, "user");
      assert.equal(run("hack", "u3@example.tg").status, 1);
    });
  });
});
