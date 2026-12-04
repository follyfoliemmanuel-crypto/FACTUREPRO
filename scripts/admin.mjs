#!/usr/bin/env node
/**
 * Outils du PROPRIÉTAIRE du projet (jamais exposés dans l'application).
 * Utilise DATABASE_URL : `vercel env pull .env.local` puis :
 *
 *   npm run admin -- promote   ton.email@exemple.com   donner le rôle admin
 *   npm run admin -- revoke    ancien.admin@exemple.com retirer le rôle admin
 *   npm run admin -- reset-2fa ton.email@exemple.com   téléphone perdu : nouvel enrôlement 2FA
 *
 * Le compte doit exister : inscrivez-vous d'abord dans l'application.
 */
import pg from "pg";

function databaseUrl() {
  const e = process.env;
  const direct = e.DATABASE_URL_UNPOOLED || e.POSTGRES_URL_NON_POOLING;
  if (direct) return direct;
  if (e.DATABASE_URL || e.POSTGRES_URL) return e.DATABASE_URL || e.POSTGRES_URL;
  const key = Object.keys(e).find((k) => k.endsWith("_DATABASE_URL"));
  return key ? e[key] : undefined;
}

const [command, rawEmail] = process.argv.slice(2);
const email = (rawEmail ?? "").trim().toLowerCase();
const usage = "Usage : npm run admin -- <promote|revoke|reset-2fa> email@exemple.com";
if (!["promote", "revoke", "reset-2fa"].includes(command) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error(usage);
  process.exit(1);
}
const url = databaseUrl();
if (!url) {
  console.error("DATABASE_URL manquante (ex. : vercel env pull .env.local).");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("begin");
  const { rows } = await client.query(`select id from auth."user" where lower(email) = $1`, [email]);
  if (!rows[0]) throw new Error(`Aucun compte pour ${email}. Inscrivez-vous d'abord dans l'application.`);
  const userId = rows[0].id;
  await client.query(`insert into fp.profiles (user_id) values ($1) on conflict (user_id) do nothing`, [userId]);

  let message;
  if (command === "promote" || command === "revoke") {
    const role = command === "promote" ? "admin" : "user";
    await client.query(`update fp.profiles set role = $2, updated_at = now() where user_id = $1`, [userId, role]);
    // Tout changement de rôle exige une nouvelle vérification 2FA.
    await client.query(`update auth.session set mfa_verified_at = null where user_id = $1`, [userId]);
    message = role === "admin"
      ? `${email} est administrateur. Ouvrez /admin pour activer la double authentification.`
      : `${email} n'est plus administrateur.`;
  } else {
    await client.query(`delete from auth.two_factor where user_id = $1`, [userId]);
    await client.query(`update auth."user" set two_factor_enabled = false, updated_at = now() where id = $1`, [userId]);
    await client.query(`update auth.session set mfa_verified_at = null where user_id = $1`, [userId]);
    message = `2FA réinitialisée pour ${email} : un nouvel enrôlement sera demandé sur /admin.`;
  }
  await client.query(
    `insert into fp.audit_log (actor_id, action, target_id, details) values (null, $1, $2, $3)`,
    [`owner.${command}`, userId, JSON.stringify({ email })],
  );
  await client.query("commit");
  console.log(`✔ ${message}`);
} catch (e) {
  await client.query("rollback").catch(() => {});
  console.error(`✖ ${e.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
