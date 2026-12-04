-- =============================================================================
-- FACTURE PRO — 0006 : passage à Better Auth (connexion intégrée à l'application)
--
-- Ajout seulement : aucune table, donnée ni migration précédente n'est supprimée.
--  * Schéma `auth` : tables de Better Auth (comptes, sessions, 2FA TOTP,
--    limitation de débit). Elles sont lues/écrites par Better Auth via Drizzle
--    (src/db/schema.ts doit rester identique à ce fichier).
--  * La 2FA administrateur est désormais celle de Better Auth (Google
--    Authenticator). La base continue de la vérifier elle-même : une fonction
--    admin n'aboutit que si la session Better Auth transmise par le serveur
--    (app.session_id) appartient à l'admin, est valide et a été confirmée par
--    un code TOTP depuis moins de 12 h.
--  * Les anciennes tables/fonctions TOTP (0004) restent en place mais
--    n'ouvrent plus aucun accès.
-- Idempotent : peut être rejoué sans erreur.
-- =============================================================================

create schema if not exists auth;
comment on schema auth is 'FACTURE PRO : tables Better Auth (comptes, sessions, 2FA)';

create table if not exists auth."user" (
  id                 text primary key,
  name               text not null,
  email              text not null,
  email_verified     boolean not null default false,
  image              text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  two_factor_enabled boolean default false
);
create unique index if not exists user_email_key on auth."user" (email);

create table if not exists auth.session (
  id              text primary key,
  expires_at      timestamptz not null,
  token           text not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  ip_address      text,
  user_agent      text,
  user_id         text not null references auth."user" (id) on delete cascade,
  -- Posé par FACTURE PRO après un code TOTP valide (jamais par le navigateur).
  mfa_verified_at timestamptz
);
create unique index if not exists session_token_key on auth.session (token);
create index if not exists session_user_id_idx on auth.session (user_id);

create table if not exists auth.account (
  id                       text primary key,
  account_id               text not null,
  provider_id              text not null,
  user_id                  text not null references auth."user" (id) on delete cascade,
  access_token             text,
  refresh_token            text,
  id_token                 text,
  access_token_expires_at  timestamptz,
  refresh_token_expires_at timestamptz,
  scope                    text,
  password                 text,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index if not exists account_user_id_idx on auth.account (user_id);

create table if not exists auth.verification (
  id         text primary key,
  identifier text not null,
  value      text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists verification_identifier_idx on auth.verification (identifier);

create table if not exists auth.two_factor (
  id                        text primary key,
  secret                    text not null,
  backup_codes              text not null,
  user_id                   text not null references auth."user" (id) on delete cascade,
  verified                  boolean default true,
  failed_verification_count integer default 0,
  locked_until              timestamptz
);
create index if not exists two_factor_secret_idx on auth.two_factor (secret);
create index if not exists two_factor_user_id_idx on auth.two_factor (user_id);

create table if not exists auth.rate_limit (
  id           text primary key,
  key          text not null,
  count        integer not null,
  last_request bigint not null
);
create unique index if not exists rate_limit_key_key on auth.rate_limit (key);

-- Personne d'autre que le propriétaire (et le rôle applicatif, s'il est encore
-- utilisé) ne touche à ces tables.
revoke all on schema auth from public;
revoke all on all tables in schema auth from public;
grant usage on schema auth to facturepro_app;
grant select, insert, update, delete on all tables in schema auth to facturepro_app;

-- ---------------------------------------------------------------------------
-- Vérification 2FA dans la base (remplace la version 0004, jetons maison)
-- ---------------------------------------------------------------------------
insert into app.settings (key, value) values ('admin_mfa_hours', '12')
on conflict (key) do nothing;

create or replace function app._mfa_session_valid(p_user text) returns boolean
language sql stable security definer set search_path = pg_catalog, app, extensions, public as $$
  select exists (
    select 1
    from auth.session s
    join auth."user" u on u.id = s.user_id and u.two_factor_enabled is true
    where s.id = nullif(current_setting('app.session_id', true), '')
      and s.user_id = p_user
      and s.expires_at > now()
      and s.mfa_verified_at is not null
      and s.mfa_verified_at > now() - make_interval(hours => app._setting_int('admin_mfa_hours', 12))
  )
$$;
revoke all on function app._mfa_session_valid(text) from public, facturepro_app;

-- Le changement de rôle (retrait OU nouvel octroi) invalide les validations 2FA
-- des sessions en cours : il faudra ressaisir un code.
create or replace function app.users_role_changed() returns trigger
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
begin
  update auth.session set mfa_verified_at = null where user_id = new.id and mfa_verified_at is not null;
  return new;
end $$;
revoke all on function app.users_role_changed() from public, facturepro_app;

drop trigger if exists users_role_changed on app.users;
create trigger users_role_changed after update of role on app.users
  for each row when (old.role is distinct from new.role)
  execute function app.users_role_changed();

-- Journal : enrôlement 2FA confirmé (appelé par le serveur juste après Better Auth).
create or replace function app.admin_mfa_enrolled() returns void
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
begin
  u := app.require_admin_role();
  if not exists (select 1 from auth."user" where id = u.id and two_factor_enabled is true) then
    raise exception '2FA non activée' using errcode = '42501';
  end if;
  if not exists (select 1 from app.audit_log where action = 'admin.mfa_enrolled' and actor_id = u.id
                   and created_at > now() - interval '5 minutes') then
    perform app.log_action(u.id, 'admin', 'admin.mfa_enrolled', u.id, '{}'::jsonb);
  end if;
end $$;
revoke all on function app.admin_mfa_enrolled() from public;
grant execute on function app.admin_mfa_enrolled() to facturepro_app;

-- Téléphone perdu : réinitialisation par le PROPRIÉTAIRE du projet uniquement
-- (npm run admin -- reset-2fa email, ou cette fonction dans la console Neon).
create or replace function app.reset_admin_2fa(p_email text) returns text
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
begin
  select * into u from app.users where lower(email) = lower(trim(p_email));
  if u.id is null then
    raise exception 'Aucun compte pour %', p_email;
  end if;
  delete from auth.two_factor where user_id = u.id;
  update auth."user" set two_factor_enabled = false, updated_at = now() where id = u.id;
  update auth.session set mfa_verified_at = null where user_id = u.id;
  perform app.log_action(null, 'system', 'admin.mfa_reset', u.id, jsonb_build_object('email', u.email));
  return '2FA réinitialisée pour ' || u.email || ' : un nouvel enrôlement sera demandé sur /admin.';
end $$;
revoke all on function app.reset_admin_2fa(text) from public, facturepro_app;

-- Purge planifiée des tables Better Auth (sessions et jetons expirés).
create or replace function app.purge_auth_tables() returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  v_sessions int; v_verifications int; v_rate int;
begin
  delete from auth.session where expires_at < now() - interval '1 day';
  get diagnostics v_sessions = row_count;
  delete from auth.verification where expires_at < now() - interval '1 day';
  get diagnostics v_verifications = row_count;
  delete from auth.rate_limit where last_request < (extract(epoch from now() - interval '1 day') * 1000)::bigint;
  get diagnostics v_rate = row_count;
  return jsonb_build_object('sessions', v_sessions, 'verifications', v_verifications, 'rate_limit', v_rate);
end $$;
revoke all on function app.purge_auth_tables() from public;
grant execute on function app.purge_auth_tables() to facturepro_app;

-- Surveillance des connexions : un compte existe s'il est dans le miroir
-- applicatif OU déjà créé par Better Auth (inscrit mais jamais revenu).
create or replace function app._account_exists(p_email text) returns text
language plpgsql stable security definer set search_path = pg_catalog, app as $$
declare
  v text;
begin
  select id into v from app.users where lower(email) = lower(trim(p_email));
  if v is null then
    select id into v from auth."user" where lower(email) = lower(trim(p_email)) limit 1;
  end if;
  return v;
end $$;
revoke all on function app._account_exists(text) from public, facturepro_app;
