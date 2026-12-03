#!/usr/bin/env node
/**
 * Outils du PROPRIÉTAIRE du projet (jamais exposés dans l'application).
 * Utilise DATABASE_URL (copiez-la depuis Vercel → Settings → Environment
 * Variables, ou `vercel env pull .env.local`).
 *
 *   npm run admin -- promote ton.email@exemple.com     premier admin, ou admin supplémentaire
 *   npm run admin -- revoke  ancien.admin@exemple.com  retirer le rôle admin
 *   npm run admin -- reset-2fa ton.email@exemple.com   téléphone perdu : nouvel enrôlement 2FA
 *
 * Le compte doit exister : inscrivez-vous dans l'app et ouvrez-la une fois.
 */
import pg from "pg";

const [command, email] = process.argv.slice(2);
const usage = "Usage : npm run admin -- <promote|revoke|reset-2fa> email@exemple.com";
if (!command || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error(usage);
  process.exit(1);
}
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquante (ex. : vercel env pull .env.local, puis relancez avec ces variables).");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  let sql;
  if (command === "promote") {
    const { rows } = await client.query("select exists (select 1 from app.users where role = 'admin') as has_admin");
    sql = rows[0].has_admin ? "select app.grant_admin($1, true) as msg" : "select app.bootstrap_first_admin($1) as msg";
  } else if (command === "revoke") {
    sql = "select app.grant_admin($1, false) as msg";
  } else if (command === "reset-2fa") {
    sql = "select app.reset_admin_2fa($1) as msg";
  } else {
    throw new Error(usage);
  }
  const { rows } = await client.query(sql, [email]);
  console.log(`✔ ${rows[0].msg}`);
} catch (e) {
  console.error(`✖ ${e.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
