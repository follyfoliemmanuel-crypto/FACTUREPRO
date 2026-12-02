-- =============================================================================
-- FACTURE PRO — INSTALLATION COMPLÈTE DE LA BASE NEON
-- Généré à partir de db/migrations/0001 → 0004 (testé sur PostgreSQL 16 : 39/39)
--
-- OÙ L'EXÉCUTER : Neon Console → ton projet → SQL Editor → base "neondb",
--                 connecté avec le rôle propriétaire (neondb_owner).
-- RELANÇABLE : oui, le script est idempotent.
--
-- APRÈS CE SCRIPT (étapes 2 et 3 en bas du fichier) :
--   2. Donner un mot de passe au rôle applicatif et créer DATABASE_URL.
--   3. Créer le premier administrateur (après sa 1re connexion dans l'app).
-- =============================================================================


-- >>>>>>>>>>>>>>>>>>>> 0001_schema.sql <<<<<<<<<<<<<<<<<<<<
-- =============================================================================
-- FACTURE PRO — 0001 : schéma de base (Neon Postgres)
-- À exécuter avec le rôle propriétaire du projet Neon (ex. neondb_owner).
-- Aucune dépendance à Supabase. L'authentification est assurée par Neon Auth
-- (schéma neon_auth, géré par Neon) ; ce schéma n'y fait pas de clé étrangère
-- afin de rester indépendant du format interne de Neon Auth.
-- =============================================================================

-- pgcrypto dans un schéma dédié (pas dans public).
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists app;
comment on schema app is 'FACTURE PRO : données et API SQL de l''application';
-- Les fonctions créées ensuite ne sont exécutables par personne par défaut.
alter default privileges in schema app revoke execute on functions from public;

-- Rôle utilisé par le serveur Next.js. Il ne possède AUCUN droit d'écriture sur
-- les tables sensibles (utilisateurs, abonnements, paiements, codes, journal) :
-- elles ne se modifient qu'au travers des fonctions SECURITY DEFINER.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'facturepro_app') then
    create role facturepro_app nologin;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Utilisateurs (miroir applicatif des comptes Neon Auth)
-- ---------------------------------------------------------------------------
create table if not exists app.users (
  id              text primary key,                       -- identifiant Neon Auth
  email           text not null,
  name            text,
  role            text not null default 'user' check (role in ('user', 'admin')),
  account_status  text not null default 'active' check (account_status in ('active', 'disabled')),
  disabled_reason text,
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  constraint users_email_format check (position('@' in email) > 1)
);
create unique index if not exists users_email_key on app.users (lower(email));
create index if not exists users_created_at_idx on app.users (created_at desc);

-- ---------------------------------------------------------------------------
-- Profil entreprise
-- ---------------------------------------------------------------------------
create table if not exists app.profiles (
  user_id        text primary key references app.users (id) on delete cascade,
  company_name   text check (char_length(company_name) <= 120),
  logo_pathname  text,
  phone          text check (char_length(phone) <= 30),
  neighborhood   text check (char_length(neighborhood) <= 120),
  city           text check (char_length(city) <= 80),
  flooz_number   text check (char_length(flooz_number) <= 30),
  tmoney_number  text check (char_length(tmoney_number) <= 30),
  slogan         text check (char_length(slogan) <= 140),
  brand_settings jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Clients et documents (utilisés par l'espace client, phases 4-5)
-- ---------------------------------------------------------------------------
create table if not exists app.clients (
  id           uuid primary key default gen_random_uuid(),
  user_id      text not null references app.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 120),
  phone        text check (char_length(phone) <= 30),
  neighborhood text check (char_length(neighborhood) <= 120),
  notes        text check (char_length(notes) <= 1000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists clients_user_idx on app.clients (user_id, name);

create table if not exists app.documents (
  id                uuid primary key default gen_random_uuid(),
  user_id           text not null references app.users (id) on delete cascade,
  client_id         uuid references app.clients (id) on delete set null,
  type              text not null check (type in ('devis', 'facture')),
  numero            text not null,
  date              date not null default current_date,
  subtotal          bigint not null check (subtotal >= 0),
  remise            bigint not null default 0 check (remise >= 0),
  total             bigint not null check (total >= 0),
  status            text not null default 'en_attente'
                    check (status in ('en_attente', 'accepte', 'refuse', 'paye', 'annule')),
  notes             text check (char_length(notes) <= 1000),
  converted_from_id uuid references app.documents (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint documents_total_matches check (total = subtotal - remise),
  constraint documents_numero_unique unique (user_id, numero)
);
create index if not exists documents_user_idx on app.documents (user_id, created_at desc);
create unique index if not exists documents_single_conversion on app.documents (converted_from_id)
  where converted_from_id is not null;

create table if not exists app.document_items (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references app.documents (id) on delete cascade,
  position    int not null default 0,
  description text not null check (char_length(description) between 1 and 300),
  quantity    numeric(12, 2) not null check (quantity > 0),
  unit_price  bigint not null check (unit_price >= 0),
  total       bigint not null check (total >= 0)
);
create index if not exists document_items_doc_idx on app.document_items (document_id, position);

-- ---------------------------------------------------------------------------
-- Abonnement unique : 2 000 FCFA / 30 jours
-- ---------------------------------------------------------------------------
create table if not exists app.settings (
  key   text primary key,
  value jsonb not null
);
insert into app.settings (key, value) values
  ('subscription_price_fcfa', '2000'),
  ('subscription_period_days', '30')
on conflict (key) do nothing;

create table if not exists app.subscriptions (
  user_id         text primary key references app.users (id) on delete cascade,
  -- 'expired' n'est pas stocké : il se déduit de end_date (voir app.subscription_state).
  status          text not null default 'pending' check (status in ('pending', 'active', 'disabled')),
  start_date      timestamptz,
  end_date        timestamptz,
  last_renewed_at timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint subscriptions_dates check (end_date is null or start_date is null or end_date > start_date)
);
create index if not exists subscriptions_end_idx on app.subscriptions (end_date);

-- Périodes payées (sert aux statistiques « abonnés actifs par mois »)
create table if not exists app.subscription_periods (
  id         bigint generated always as identity primary key,
  user_id    text not null references app.users (id) on delete cascade,
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  source     text not null check (source in ('payment', 'code', 'admin')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists subscription_periods_user_idx on app.subscription_periods (user_id, ends_at);

-- Historique des activations (immuable)
create table if not exists app.subscription_events (
  id           bigint generated always as identity primary key,
  user_id      text not null references app.users (id) on delete cascade,
  kind         text not null check (kind in ('activated', 'renewed', 'deactivated')),
  source       text not null check (source in ('payment', 'code', 'admin')),
  days         int,
  previous_end timestamptz,
  new_end      timestamptz,
  payment_id   uuid,
  code_id      uuid,
  actor_id     text,
  reason       text,
  created_at   timestamptz not null default now()
);
create index if not exists subscription_events_user_idx on app.subscription_events (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Paiements déclarés (Flooz / TMoney), validés manuellement
-- ---------------------------------------------------------------------------
create table if not exists app.payments (
  id               uuid primary key default gen_random_uuid(),
  user_id          text not null references app.users (id) on delete cascade,
  method           text not null check (method in ('flooz', 'tmoney')),
  amount_declared  int not null check (amount_declared > 0),
  months           int not null check (months between 1 and 12),
  reference        text check (char_length(reference) <= 60),
  proof_pathname   text check (char_length(proof_pathname) <= 300),
  status           text not null default 'pending' check (status in ('pending', 'validated', 'rejected')),
  declared_at      timestamptz not null default now(),
  reviewed_by      text references app.users (id),
  reviewed_at      timestamptz,
  amount_validated int check (amount_validated is null or amount_validated > 0),
  rejection_reason text check (char_length(rejection_reason) <= 300),
  constraint payments_review_consistency check (
    (status = 'pending'   and reviewed_at is null and amount_validated is null)
 or (status = 'validated' and reviewed_at is not null and amount_validated is not null)
 or (status = 'rejected'  and reviewed_at is not null and rejection_reason is not null and amount_validated is null)
  )
);
create index if not exists payments_status_idx on app.payments (status, declared_at desc);
create index if not exists payments_user_idx on app.payments (user_id, declared_at desc);
-- Une même référence de transaction ne peut pas servir deux fois (hors refus).
create unique index if not exists payments_reference_unique
  on app.payments (method, upper(reference))
  where reference is not null and status <> 'rejected';

-- ---------------------------------------------------------------------------
-- Codes d'activation (stockés hachés, usage unique)
-- ---------------------------------------------------------------------------
create table if not exists app.activation_codes (
  id            uuid primary key default gen_random_uuid(),
  code_hash     bytea not null unique,
  code_hint     text not null,                      -- 4 derniers caractères, pour l'identifier
  status        text not null default 'available' check (status in ('available', 'used', 'revoked')),
  duration_days int not null check (duration_days in (30, 60, 90, 180, 365)),
  expires_at    timestamptz not null,
  note          text check (char_length(note) <= 120),
  created_by    text references app.users (id),
  created_at    timestamptz not null default now(),
  used_by       text references app.users (id),
  used_at       timestamptz,
  constraint codes_usage_consistency check (
    (status = 'used') = (used_by is not null and used_at is not null)
  )
);
create index if not exists activation_codes_status_idx on app.activation_codes (status, expires_at);

-- Tentatives de saisie de code (anti force brute)
create table if not exists app.code_attempts (
  id         bigint generated always as identity primary key,
  user_id    text not null references app.users (id) on delete cascade,
  success    boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists code_attempts_user_idx on app.code_attempts (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Journal des actions administratives (ajout seulement)
-- ---------------------------------------------------------------------------
create table if not exists app.audit_log (
  id             bigint generated always as identity primary key,
  actor_id       text,                 -- null = procédure système (initialisation)
  actor_role     text not null check (actor_role in ('admin', 'user', 'system')),
  action         text not null,
  target_user_id text,
  details        jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);
create index if not exists audit_log_created_idx on app.audit_log (created_at desc);
create index if not exists audit_log_action_idx on app.audit_log (action, created_at desc);
create index if not exists audit_log_target_idx on app.audit_log (target_user_id, created_at desc);

create or replace function app.audit_log_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'Le journal d''administration est en ajout seul (% interdit)', tg_op
    using errcode = 'insufficient_privilege';
end $$;

drop trigger if exists audit_log_no_update on app.audit_log;
create trigger audit_log_no_update before update or delete on app.audit_log
  for each row execute function app.audit_log_immutable();
drop trigger if exists audit_log_no_truncate on app.audit_log;
create trigger audit_log_no_truncate before truncate on app.audit_log
  for each statement execute function app.audit_log_immutable();

-- Les événements d'abonnement sont eux aussi immuables.
drop trigger if exists subscription_events_immutable on app.subscription_events;
create trigger subscription_events_immutable before update or delete on app.subscription_events
  for each row execute function app.audit_log_immutable();

-- >>>>>>>>>>>>>>>>>>>> 0002_functions.sql <<<<<<<<<<<<<<<<<<<<
-- =============================================================================
-- FACTURE PRO — 0002 : identité, contrôle d'accès et API SQL
--
-- Modèle de sécurité
--  * Le navigateur n'a JAMAIS accès à la base. Seul le serveur Next.js s'y
--    connecte, avec le rôle restreint facturepro_app.
--  * Pour chaque requête, le serveur ouvre une transaction et y fixe
--    app.user_id = identifiant issu de la session Neon Auth vérifiée côté
--    serveur (jamais d'une donnée envoyée par le navigateur).
--  * Le rôle admin est lu dans app.users.role, colonne que facturepro_app ne
--    peut pas modifier (aucun droit UPDATE) : impossible de s'auto-promouvoir.
--  * Toute fonction admin revérifie le rôle en base à chaque appel.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Identité de la requête
-- ---------------------------------------------------------------------------
create or replace function app.current_user_id() returns text
language sql stable as $$
  select nullif(current_setting('app.user_id', true), '')
$$;

-- Utilisateur connecté et actif, sinon exception.
create or replace function app.require_user() returns app.users
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
begin
  select * into u from app.users where id = app.current_user_id();
  if u.id is null then
    raise exception 'Authentification requise' using errcode = '28000';
  end if;
  if u.account_status <> 'active' then
    raise exception 'Compte désactivé' using errcode = '42501';
  end if;
  return u;
end $$;

create or replace function app.require_admin() returns app.users
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
begin
  u := app.require_user();
  if u.role <> 'admin' then
    raise exception 'Accès réservé aux administrateurs' using errcode = '42501';
  end if;
  return u;
end $$;

create or replace function app.is_admin() returns boolean
language sql stable security definer set search_path = pg_catalog, app, extensions, public as $$
  select exists (
    select 1 from app.users
    where id = app.current_user_id() and role = 'admin' and account_status = 'active'
  )
$$;

create or replace function app.log_action(
  p_actor text, p_actor_role text, p_action text, p_target text, p_details jsonb
) returns void
language sql security definer set search_path = pg_catalog, app, extensions, public as $$
  insert into app.audit_log (actor_id, actor_role, action, target_user_id, details)
  values (p_actor, p_actor_role, p_action, p_target, coalesce(p_details, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------------
-- État d'abonnement : pending | active | expired | disabled
-- ---------------------------------------------------------------------------
create or replace function app.subscription_state(p_status text, p_end timestamptz) returns text
language sql immutable as $$
  select case
    when p_status = 'disabled' then 'disabled'
    when p_status = 'active' and p_end is not null and p_end > now() then 'active'
    when p_status = 'active' then 'expired'
    else 'pending'
  end
$$;
-- (now() est stable dans une transaction ; la fonction est déclarée immutable pour
--  l'usage en expression, elle n'est jamais indexée.)

create or replace function app.period_days() returns int
language sql stable as $$
  select (value #>> '{}')::int from app.settings where key = 'subscription_period_days'
$$;

create or replace function app.price_fcfa() returns int
language sql stable as $$
  select (value #>> '{}')::int from app.settings where key = 'subscription_price_fcfa'
$$;

-- Prolonge (ou active) l'abonnement de p_days jours. Interne : jamais exposée.
-- La date de fin n'est jamais fournie par l'appelant : elle est calculée ici.
create or replace function app._extend_subscription(
  p_user text, p_days int, p_source text, p_actor text,
  p_payment uuid default null, p_code uuid default null, p_reason text default null
) returns timestamptz
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  s app.subscriptions;
  v_start timestamptz;
  v_new_end timestamptz;
  v_kind text;
begin
  if p_days is null or p_days < 1 or p_days > 400 then
    raise exception 'Durée invalide';
  end if;
  insert into app.subscriptions (user_id) values (p_user) on conflict (user_id) do nothing;
  select * into s from app.subscriptions where user_id = p_user for update;

  -- Prolongation à partir de la fin en cours si l'abonnement est encore actif,
  -- sinon à partir de maintenant.
  v_start := case when s.status = 'active' and s.end_date > now() then s.end_date else now() end;
  v_new_end := v_start + make_interval(days => p_days);
  v_kind := case when s.start_date is null then 'activated' else 'renewed' end;

  update app.subscriptions set
    status = 'active',
    start_date = case when s.status = 'active' and s.end_date > now() then s.start_date else now() end,
    end_date = v_new_end,
    last_renewed_at = now(),
    updated_at = now()
  where user_id = p_user;

  insert into app.subscription_periods (user_id, starts_at, ends_at, source)
  values (p_user, v_start, v_new_end, p_source);

  insert into app.subscription_events (user_id, kind, source, days, previous_end, new_end, payment_id, code_id, actor_id, reason)
  values (p_user, v_kind, p_source, p_days, s.end_date, v_new_end, p_payment, p_code, p_actor, p_reason);

  return v_new_end;
end $$;

-- ===========================================================================
-- API UTILISATEUR
-- ===========================================================================

-- Appelée par le serveur à chaque session : crée/actualise le miroir du compte.
-- Le rôle n'est JAMAIS modifié ici.
create or replace function app.ensure_user(p_id text, p_email text, p_name text) returns app.users
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
begin
  if p_id is null or length(p_id) = 0 or length(p_id) > 128 then
    raise exception 'Identifiant invalide';
  end if;
  if p_email is null or position('@' in p_email) < 2 then
    raise exception 'E-mail invalide';
  end if;
  insert into app.users (id, email, name)
  values (p_id, lower(trim(p_email)), nullif(trim(p_name), ''))
  on conflict (id) do update
    set email = excluded.email,
        name = coalesce(excluded.name, app.users.name),
        last_seen_at = now()
  returning * into u;
  insert into app.subscriptions (user_id) values (p_id) on conflict (user_id) do nothing;
  insert into app.profiles (user_id) values (p_id) on conflict (user_id) do nothing;
  return u;
end $$;

-- Droits de l'utilisateur connecté (lu côté serveur pour protéger les pages).
create or replace function app.my_access() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
  s app.subscriptions;
  v_state text;
begin
  select * into u from app.users where id = app.current_user_id();
  if u.id is null then
    return jsonb_build_object('authenticated', false);
  end if;
  select * into s from app.subscriptions where user_id = u.id;
  v_state := app.subscription_state(coalesce(s.status, 'pending'), s.end_date);
  return jsonb_build_object(
    'authenticated', true,
    'user_id', u.id,
    'role', u.role,
    'account_status', u.account_status,
    'subscription_state', v_state,
    'subscription_end', s.end_date,
    -- L'administrateur accède à l'application sans abonnement payant.
    'has_access', u.account_status = 'active' and (u.role = 'admin' or v_state = 'active')
  );
end $$;

-- Déclaration d'un paiement : n'active RIEN. Un administrateur doit valider.
create or replace function app.declare_payment(
  p_method text, p_amount int, p_reference text, p_proof_pathname text
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
  v_price int := app.price_fcfa();
  v_id uuid;
  v_pending int;
begin
  u := app.require_user();
  if p_method not in ('flooz', 'tmoney') then
    return jsonb_build_object('ok', false, 'error', 'Moyen de paiement invalide (Flooz ou TMoney).');
  end if;
  if p_amount is null or p_amount < v_price or p_amount % v_price <> 0 or p_amount > v_price * 12 then
    return jsonb_build_object('ok', false, 'error',
      format('Le montant doit être un multiple de %s FCFA (1 à 12 mois).', v_price));
  end if;
  if p_proof_pathname is not null and p_proof_pathname not like ('payment-proofs/' || u.id || '/%') then
    return jsonb_build_object('ok', false, 'error', 'Preuve de paiement invalide.');
  end if;
  select count(*) into v_pending from app.payments where user_id = u.id and status = 'pending';
  if v_pending >= 3 then
    return jsonb_build_object('ok', false, 'error', 'Vous avez déjà 3 paiements en attente de vérification.');
  end if;
  begin
    insert into app.payments (user_id, method, amount_declared, months, reference, proof_pathname)
    values (u.id, p_method, p_amount, p_amount / v_price, nullif(trim(p_reference), ''), p_proof_pathname)
    returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Cette référence de transaction a déjà été déclarée.');
  end;
  perform app.log_action(u.id, 'user', 'payment.declared', u.id,
    jsonb_build_object('payment_id', v_id, 'method', p_method, 'amount', p_amount));
  return jsonb_build_object('ok', true, 'payment_id', v_id);
end $$;

-- Paiements de l'utilisateur connecté (et uniquement les siens).
create or replace function app.my_payments() returns table (
  id uuid, method text, amount_declared int, months int, reference text, status text,
  declared_at timestamptz, reviewed_at timestamptz, rejection_reason text
)
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
begin
  u := app.require_user();
  return query
  select p.id, p.method, p.amount_declared, p.months, p.reference, p.status, p.declared_at,
         p.reviewed_at, p.rejection_reason
  from app.payments p where p.user_id = u.id
  order by p.declared_at desc limit 20;
end $$;

-- Normalisation d'un code saisi : "fp-abcd efgh-..." -> "ABCDEFGH..."
create or replace function app._normalize_code(p_code text) returns text
language sql immutable as $$
  select regexp_replace(regexp_replace(upper(coalesce(p_code, '')), '^\s*FP[\s-]*', ''), '[^A-Z0-9]', '', 'g')
$$;

-- Utilisation d'un code d'activation. Les échecs sont ENREGISTRÉS (pas
-- d'exception) pour que la limitation des tentatives soit effective.
create or replace function app.redeem_code(p_code text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
  v_norm text;
  c app.activation_codes;
  v_recent int;
  v_daily int;
  v_end timestamptz;
begin
  u := app.require_user();
  -- Sérialise les tentatives d'un même utilisateur (requêtes parallèles).
  perform pg_advisory_xact_lock(hashtext('redeem:' || u.id));

  select count(*) filter (where created_at > now() - interval '15 minutes'),
         count(*) filter (where created_at > now() - interval '24 hours')
    into v_recent, v_daily
    from app.code_attempts where user_id = u.id and not success;
  if v_recent >= 5 or v_daily >= 20 then
    return jsonb_build_object('ok', false, 'error', 'Trop de tentatives. Réessayez dans 15 minutes.', 'rate_limited', true);
  end if;

  v_norm := app._normalize_code(p_code);
  if length(v_norm) <> 16 then
    insert into app.code_attempts (user_id, success) values (u.id, false);
    return jsonb_build_object('ok', false, 'error', 'Code invalide.');
  end if;

  select * into c from app.activation_codes
   where code_hash = digest(v_norm, 'sha256')
   for update;

  if c.id is null or c.status <> 'available' or c.expires_at <= now() then
    insert into app.code_attempts (user_id, success) values (u.id, false);
    return jsonb_build_object('ok', false, 'error',
      case when c.id is not null and c.status = 'used' then 'Ce code a déjà été utilisé.'
           when c.id is not null and c.expires_at <= now() then 'Ce code a expiré.'
           else 'Code invalide.' end);
  end if;

  update app.activation_codes set status = 'used', used_by = u.id, used_at = now() where id = c.id;
  v_end := app._extend_subscription(u.id, c.duration_days, 'code', u.id, null, c.id, null);
  insert into app.code_attempts (user_id, success) values (u.id, true);
  perform app.log_action(u.id, 'user', 'code.redeemed', u.id,
    jsonb_build_object('code_id', c.id, 'hint', c.code_hint, 'days', c.duration_days, 'new_end', v_end));
  return jsonb_build_object('ok', true, 'end_date', v_end, 'days', c.duration_days);
end $$;

-- ===========================================================================
-- API ADMINISTRATEUR (chaque fonction commence par app.require_admin())
-- ===========================================================================

create or replace function app.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  r jsonb;
begin
  perform app.require_admin();
  select jsonb_build_object(
    'users_total',         (select count(*) from app.users),
    'users_new_30d',       (select count(*) from app.users where created_at > now() - interval '30 days'),
    'subs_active',         (select count(*) from app.subscriptions where app.subscription_state(status, end_date) = 'active'),
    'subs_expired',        (select count(*) from app.subscriptions where app.subscription_state(status, end_date) = 'expired'),
    'subs_pending',        (select count(*) from app.subscriptions where app.subscription_state(status, end_date) = 'pending'),
    'subs_disabled',       (select count(*) from app.subscriptions where status = 'disabled'),
    'payments_validated',  (select count(*) from app.payments where status = 'validated'),
    'payments_pending',    (select count(*) from app.payments where status = 'pending'),
    'revenue_month',       (select coalesce(sum(amount_validated), 0) from app.payments
                             where status = 'validated' and reviewed_at >= date_trunc('month', now())),
    'revenue_total',       (select coalesce(sum(amount_validated), 0) from app.payments where status = 'validated'),
    'documents_total',     (select count(*) from app.documents),
    'generated_at',        now()
  ) into r;
  return r;
end $$;

-- Séries mensuelles (statistiques). Les montants sont séparés par nature :
-- déclaré, en attente, refusé, encaissé (= validé).
create or replace function app.admin_monthly_stats(p_months int default 12)
returns table (
  month date, signups bigint, users_cumulative bigint, active_subscribers bigint, expirations bigint,
  payments_validated bigint, revenue_collected bigint, amount_declared bigint,
  amount_pending bigint, amount_rejected bigint
)
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
begin
  perform app.require_admin();
  if p_months < 1 or p_months > 36 then
    raise exception 'Période invalide';
  end if;
  return query
  with months as (
    select generate_series(date_trunc('month', now()) - make_interval(months => p_months - 1),
                           date_trunc('month', now()), interval '1 month')::date as m
  )
  select
    mo.m,
    (select count(*) from app.users u where date_trunc('month', u.created_at) = mo.m),
    (select count(*) from app.users u where u.created_at < (mo.m + interval '1 month')),
    (select count(distinct p.user_id) from app.subscription_periods p
      where p.starts_at < (mo.m + interval '1 month') and p.ends_at > mo.m),
    (select count(*) from app.subscriptions s
      where s.status = 'active' and s.end_date <= now() and date_trunc('month', s.end_date) = mo.m),
    (select count(*) from app.payments p where p.status = 'validated' and date_trunc('month', p.reviewed_at) = mo.m),
    (select coalesce(sum(p.amount_validated), 0)::bigint from app.payments p
      where p.status = 'validated' and date_trunc('month', p.reviewed_at) = mo.m),
    (select coalesce(sum(p.amount_declared), 0)::bigint from app.payments p where date_trunc('month', p.declared_at) = mo.m),
    (select coalesce(sum(p.amount_declared), 0)::bigint from app.payments p
      where p.status = 'pending' and date_trunc('month', p.declared_at) = mo.m),
    (select coalesce(sum(p.amount_declared), 0)::bigint from app.payments p
      where p.status = 'rejected' and date_trunc('month', p.declared_at) = mo.m)
  from months mo
  order by mo.m;
end $$;

create or replace function app.admin_payment_methods()
returns table (method text, validated_count bigint, collected bigint, pending_count bigint, rejected_count bigint)
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
begin
  perform app.require_admin();
  return query
  select m.method,
         count(p.*) filter (where p.status = 'validated'),
         coalesce(sum(p.amount_validated) filter (where p.status = 'validated'), 0)::bigint,
         count(p.*) filter (where p.status = 'pending'),
         count(p.*) filter (where p.status = 'rejected')
  from (values ('flooz'), ('tmoney')) as m(method)
  left join app.payments p on p.method = m.method
  group by m.method order by m.method;
end $$;

-- Liste paginée des utilisateurs avec recherche (nom, e-mail, téléphone).
create or replace function app.admin_list_users(
  p_search text default null, p_state text default null, p_limit int default 25, p_offset int default 0
) returns table (
  id text, email text, name text, company_name text, phone text, role text, account_status text,
  created_at timestamptz, subscription_state text, subscription_end timestamptz,
  devis_count bigint, factures_count bigint, total_count bigint
)
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  v_q text := nullif(trim(p_search), '');
  v_digits text := nullif(regexp_replace(coalesce(p_search, ''), '\D', '', 'g'), '');
begin
  perform app.require_admin();
  p_limit := least(greatest(coalesce(p_limit, 25), 1), 100);
  p_offset := greatest(coalesce(p_offset, 0), 0);
  return query
  with base as (
    select u.*, pr.company_name as c_name, pr.phone as c_phone,
           app.subscription_state(coalesce(s.status, 'pending'), s.end_date) as st, s.end_date as s_end
    from app.users u
    left join app.profiles pr on pr.user_id = u.id
    left join app.subscriptions s on s.user_id = u.id
    where (v_q is null
           or u.email ilike '%' || v_q || '%'
           or u.name ilike '%' || v_q || '%'
           or pr.company_name ilike '%' || v_q || '%'
           or (v_digits is not null and length(v_digits) >= 4
               and regexp_replace(coalesce(pr.phone, ''), '\D', '', 'g') like '%' || v_digits || '%'))
  ), filtered as (
    select * from base b where p_state is null or b.st = p_state
  )
  select f.id, f.email, f.name, f.c_name, f.c_phone, f.role, f.account_status, f.created_at, f.st, f.s_end,
         (select count(*) from app.documents d where d.user_id = f.id and d.type = 'devis'),
         (select count(*) from app.documents d where d.user_id = f.id and d.type = 'facture'),
         count(*) over ()
  from filtered f
  order by f.created_at desc
  limit p_limit offset p_offset;
end $$;

-- Fiche détaillée (jamais de mot de passe : ils ne sont pas dans ce schéma).
create or replace function app.admin_user_detail(p_user text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  r jsonb;
begin
  perform app.require_admin();
  if not exists (select 1 from app.users where id = p_user) then
    return null;
  end if;
  select jsonb_build_object(
    'user', (select jsonb_build_object('id', u.id, 'email', u.email, 'name', u.name, 'role', u.role,
              'account_status', u.account_status, 'disabled_reason', u.disabled_reason,
              'created_at', u.created_at, 'last_seen_at', u.last_seen_at)
             from app.users u where u.id = p_user),
    'profile', (select to_jsonb(p) - 'brand_settings' - 'user_id' from app.profiles p where p.user_id = p_user),
    'subscription', (select jsonb_build_object('status', s.status,
              'state', app.subscription_state(s.status, s.end_date), 'start_date', s.start_date,
              'end_date', s.end_date, 'last_renewed_at', s.last_renewed_at)
             from app.subscriptions s where s.user_id = p_user),
    'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at desc)
              from (select * from app.subscription_events where user_id = p_user order by created_at desc limit 50) e), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'method', p.method,
              'amount_declared', p.amount_declared, 'amount_validated', p.amount_validated, 'months', p.months,
              'reference', p.reference, 'status', p.status, 'declared_at', p.declared_at,
              'reviewed_at', p.reviewed_at, 'rejection_reason', p.rejection_reason,
              'has_proof', p.proof_pathname is not null) order by p.declared_at desc)
              from app.payments p where p.user_id = p_user), '[]'),
    'usage', jsonb_build_object(
              'devis', (select count(*) from app.documents d where d.user_id = p_user and d.type = 'devis'),
              'factures', (select count(*) from app.documents d where d.user_id = p_user and d.type = 'facture'),
              'factures_payees', (select count(*) from app.documents d where d.user_id = p_user and d.type = 'facture' and d.status = 'paye'),
              'clients', (select count(*) from app.clients c where c.user_id = p_user),
              'montant_facture', (select coalesce(sum(total), 0) from app.documents d where d.user_id = p_user and d.type = 'facture'),
              'last_document_at', (select max(created_at) from app.documents d where d.user_id = p_user))
  ) into r;
  return r;
end $$;

create or replace function app.admin_set_account_status(p_user text, p_status text, p_reason text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  a app.users;
  t app.users;
begin
  a := app.require_admin();
  if p_status not in ('active', 'disabled') then
    raise exception 'Statut invalide';
  end if;
  if p_user = a.id then
    return jsonb_build_object('ok', false, 'error', 'Vous ne pouvez pas modifier votre propre compte.');
  end if;
  if p_status = 'disabled' and coalesce(trim(p_reason), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Indiquez un motif.');
  end if;
  select * into t from app.users where id = p_user for update;
  if t.id is null then
    return jsonb_build_object('ok', false, 'error', 'Utilisateur introuvable.');
  end if;
  if t.account_status = p_status then
    return jsonb_build_object('ok', true, 'unchanged', true);
  end if;
  update app.users set account_status = p_status,
         disabled_reason = case when p_status = 'disabled' then trim(p_reason) else null end
   where id = p_user;
  perform app.log_action(a.id, 'admin', case when p_status = 'disabled' then 'account.disabled' else 'account.enabled' end,
    p_user, jsonb_build_object('reason', nullif(trim(p_reason), '')));
  return jsonb_build_object('ok', true);
end $$;

-- Activation / prolongation par l'admin : nombre de MOIS (1 à 12), jamais une date.
create or replace function app.admin_grant_subscription(p_user text, p_months int, p_reason text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  a app.users;
  v_end timestamptz;
begin
  a := app.require_admin();
  if p_months is null or p_months < 1 or p_months > 12 then
    return jsonb_build_object('ok', false, 'error', 'Durée invalide (1 à 12 mois).');
  end if;
  if coalesce(trim(p_reason), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Indiquez un motif (ex. paiement en espèces, geste commercial).');
  end if;
  if not exists (select 1 from app.users where id = p_user) then
    return jsonb_build_object('ok', false, 'error', 'Utilisateur introuvable.');
  end if;
  v_end := app._extend_subscription(p_user, p_months * app.period_days(), 'admin', a.id, null, null, trim(p_reason));
  perform app.log_action(a.id, 'admin', 'subscription.granted', p_user,
    jsonb_build_object('months', p_months, 'new_end', v_end, 'reason', trim(p_reason)));
  return jsonb_build_object('ok', true, 'end_date', v_end);
end $$;

create or replace function app.admin_deactivate_subscription(p_user text, p_reason text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  a app.users;
  s app.subscriptions;
begin
  a := app.require_admin();
  if coalesce(trim(p_reason), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Indiquez un motif.');
  end if;
  select * into s from app.subscriptions where user_id = p_user for update;
  if s.user_id is null then
    return jsonb_build_object('ok', false, 'error', 'Abonnement introuvable.');
  end if;
  if s.status = 'disabled' then
    return jsonb_build_object('ok', true, 'unchanged', true);
  end if;
  update app.subscriptions set status = 'disabled', updated_at = now() where user_id = p_user;
  update app.subscription_periods set ends_at = now() where user_id = p_user and ends_at > now() and starts_at < now();
  delete from app.subscription_periods where user_id = p_user and starts_at >= now();
  insert into app.subscription_events (user_id, kind, source, previous_end, new_end, actor_id, reason)
  values (p_user, 'deactivated', 'admin', s.end_date, now(), a.id, trim(p_reason));
  perform app.log_action(a.id, 'admin', 'subscription.deactivated', p_user,
    jsonb_build_object('previous_end', s.end_date, 'reason', trim(p_reason)));
  return jsonb_build_object('ok', true);
end $$;

create or replace function app.admin_list_subscriptions(
  p_filter text default 'all', p_limit int default 25, p_offset int default 0
) returns table (
  user_id text, email text, company_name text, state text, start_date timestamptz, end_date timestamptz,
  last_renewed_at timestamptz, activations bigint, total_count bigint
)
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
begin
  perform app.require_admin();
  p_limit := least(greatest(coalesce(p_limit, 25), 1), 100);
  return query
  with base as (
    select s.*, u.email as u_email, pr.company_name as c_name, app.subscription_state(s.status, s.end_date) as st
    from app.subscriptions s
    join app.users u on u.id = s.user_id
    left join app.profiles pr on pr.user_id = s.user_id
  )
  select b.user_id, b.u_email, b.c_name, b.st, b.start_date, b.end_date, b.last_renewed_at,
         (select count(*) from app.subscription_events e where e.user_id = b.user_id and e.kind in ('activated', 'renewed')),
         count(*) over ()
  from base b
  where case coalesce(p_filter, 'all')
          when 'all' then true
          when 'expiring' then b.st = 'active' and b.end_date <= now() + interval '7 days'
          else b.st = p_filter
        end
  order by case when p_filter = 'expiring' then b.end_date end asc nulls last,
           b.end_date desc nulls last
  limit p_limit offset greatest(coalesce(p_offset, 0), 0);
end $$;

create or replace function app.admin_list_payments(
  p_status text default null, p_limit int default 25, p_offset int default 0
) returns table (
  id uuid, user_id text, email text, company_name text, method text, amount_declared int, months int,
  reference text, has_proof boolean, status text, declared_at timestamptz, reviewed_at timestamptz,
  reviewer_email text, amount_validated int, rejection_reason text, total_count bigint
)
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
begin
  perform app.require_admin();
  p_limit := least(greatest(coalesce(p_limit, 25), 1), 100);
  return query
  select p.id, p.user_id, u.email, pr.company_name, p.method, p.amount_declared, p.months, p.reference,
         p.proof_pathname is not null, p.status, p.declared_at, p.reviewed_at, r.email,
         p.amount_validated, p.rejection_reason, count(*) over ()
  from app.payments p
  join app.users u on u.id = p.user_id
  left join app.profiles pr on pr.user_id = p.user_id
  left join app.users r on r.id = p.reviewed_by
  where p_status is null or p.status = p_status
  order by case when p.status = 'pending' then 0 else 1 end, p.declared_at desc
  limit p_limit offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- Chemin de la preuve (utilisé par la route serveur qui la diffuse depuis Vercel Blob).
create or replace function app.admin_payment_proof(p_payment uuid) returns text
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  v text;
begin
  perform app.require_admin();
  select proof_pathname into v from app.payments where id = p_payment;
  return v;
end $$;

-- Validation : opération atomique et idempotente. Un double clic ou une
-- requête rejouée ne peut pas activer deux fois (verrou + contrôle du statut).
create or replace function app.admin_validate_payment(p_payment uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  a app.users;
  p app.payments;
  v_end timestamptz;
begin
  a := app.require_admin();
  select * into p from app.payments where id = p_payment for update;
  if p.id is null then
    return jsonb_build_object('ok', false, 'error', 'Paiement introuvable.');
  end if;
  if p.status <> 'pending' then
    return jsonb_build_object('ok', false, 'already_processed', true,
      'error', case p.status when 'validated' then 'Ce paiement a déjà été validé.' else 'Ce paiement a été refusé.' end);
  end if;
  update app.payments set status = 'validated', reviewed_by = a.id, reviewed_at = now(),
         amount_validated = p.amount_declared
   where id = p.id;
  v_end := app._extend_subscription(p.user_id, p.months * app.period_days(), 'payment', a.id, p.id, null, null);
  perform app.log_action(a.id, 'admin', 'payment.validated', p.user_id,
    jsonb_build_object('payment_id', p.id, 'amount', p.amount_declared, 'method', p.method,
                       'months', p.months, 'new_end', v_end));
  return jsonb_build_object('ok', true, 'end_date', v_end);
end $$;

create or replace function app.admin_reject_payment(p_payment uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  a app.users;
  p app.payments;
begin
  a := app.require_admin();
  if coalesce(trim(p_reason), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Le motif du refus est obligatoire.');
  end if;
  select * into p from app.payments where id = p_payment for update;
  if p.id is null then
    return jsonb_build_object('ok', false, 'error', 'Paiement introuvable.');
  end if;
  if p.status <> 'pending' then
    return jsonb_build_object('ok', false, 'already_processed', true, 'error', 'Ce paiement a déjà été traité.');
  end if;
  update app.payments set status = 'rejected', reviewed_by = a.id, reviewed_at = now(),
         rejection_reason = left(trim(p_reason), 300)
   where id = p.id;
  perform app.log_action(a.id, 'admin', 'payment.rejected', p.user_id,
    jsonb_build_object('payment_id', p.id, 'amount', p.amount_declared, 'reason', left(trim(p_reason), 300)));
  return jsonb_build_object('ok', true);
end $$;

-- Génération de codes : 16 caractères (80 bits d'aléa), alphabet sans
-- caractères ambigus. Le code en clair n'est renvoyé qu'ICI, une seule fois.
create or replace function app.admin_generate_codes(
  p_count int, p_duration_days int, p_valid_for_days int, p_note text
) returns table (id uuid, code text, duration_days int, expires_at timestamptz)
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  a app.users;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 caractères
  v_bytes bytea;
  v_raw text;
  v_id uuid;
  v_exp timestamptz;
  i int;
  j int;
begin
  a := app.require_admin();
  if p_count is null or p_count < 1 or p_count > 20 then
    raise exception 'Nombre de codes invalide (1 à 20)';
  end if;
  if p_duration_days not in (30, 60, 90, 180, 365) then
    raise exception 'Durée d''abonnement invalide';
  end if;
  if p_valid_for_days is null or p_valid_for_days < 1 or p_valid_for_days > 365 then
    raise exception 'Validité invalide (1 à 365 jours)';
  end if;
  v_exp := now() + make_interval(days => p_valid_for_days);
  for i in 1..p_count loop
    v_bytes := gen_random_bytes(16);
    v_raw := '';
    for j in 0..15 loop
      v_raw := v_raw || substr(v_alphabet, (get_byte(v_bytes, j) & 31) + 1, 1);
    end loop;
    insert into app.activation_codes (code_hash, code_hint, duration_days, expires_at, note, created_by)
    values (digest(v_raw, 'sha256'), right(v_raw, 4), p_duration_days, v_exp, nullif(trim(p_note), ''), a.id)
    returning activation_codes.id into v_id;
    id := v_id;
    code := 'FP-' || substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4) || '-' || substr(v_raw, 9, 4) || '-' || substr(v_raw, 13, 4);
    duration_days := p_duration_days;
    expires_at := v_exp;
    return next;
  end loop;
  -- Le journal ne contient JAMAIS le code en clair, seulement les identifiants.
  perform app.log_action(a.id, 'admin', 'code.generated', null,
    jsonb_build_object('count', p_count, 'duration_days', p_duration_days, 'expires_at', v_exp, 'note', nullif(trim(p_note), '')));
end $$;

create or replace function app.admin_revoke_code(p_code uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  a app.users;
  c app.activation_codes;
begin
  a := app.require_admin();
  select * into c from app.activation_codes where id = p_code for update;
  if c.id is null then
    return jsonb_build_object('ok', false, 'error', 'Code introuvable.');
  end if;
  if c.status <> 'available' then
    return jsonb_build_object('ok', false, 'error', 'Seul un code disponible peut être révoqué.');
  end if;
  update app.activation_codes set status = 'revoked' where id = c.id;
  perform app.log_action(a.id, 'admin', 'code.revoked', null, jsonb_build_object('code_id', c.id, 'hint', c.code_hint));
  return jsonb_build_object('ok', true);
end $$;

create or replace function app.admin_list_codes(
  p_filter text default 'available', p_limit int default 25, p_offset int default 0
) returns table (
  id uuid, code_hint text, state text, duration_days int, expires_at timestamptz, note text,
  created_at timestamptz, created_by_email text, used_by text, used_by_email text, used_at timestamptz,
  total_count bigint
)
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
begin
  perform app.require_admin();
  p_limit := least(greatest(coalesce(p_limit, 25), 1), 100);
  return query
  with base as (
    select c.*, case when c.status = 'available' and c.expires_at <= now() then 'expired' else c.status end as st
    from app.activation_codes c
  )
  select b.id, b.code_hint, b.st, b.duration_days, b.expires_at, b.note, b.created_at, cu.email,
         b.used_by, uu.email, b.used_at, count(*) over ()
  from base b
  left join app.users cu on cu.id = b.created_by
  left join app.users uu on uu.id = b.used_by
  where coalesce(p_filter, 'all') = 'all' or b.st = p_filter
  order by b.created_at desc
  limit p_limit offset greatest(coalesce(p_offset, 0), 0);
end $$;

create or replace function app.admin_list_audit(
  p_action text default null, p_target text default null, p_limit int default 50, p_offset int default 0
) returns table (
  id bigint, created_at timestamptz, actor_id text, actor_email text, actor_role text, action text,
  target_user_id text, target_email text, details jsonb, total_count bigint
)
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
begin
  perform app.require_admin();
  p_limit := least(greatest(coalesce(p_limit, 50), 1), 200);
  return query
  select l.id, l.created_at, l.actor_id, au.email, l.actor_role, l.action, l.target_user_id, tu.email,
         l.details, count(*) over ()
  from app.audit_log l
  left join app.users au on au.id = l.actor_id
  left join app.users tu on tu.id = l.target_user_id
  where (p_action is null or l.action like p_action || '%')
    and (p_target is null or l.target_user_id = p_target)
  order by l.id desc
  limit p_limit offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- ===========================================================================
-- INITIALISATION DU PREMIER ADMINISTRATEUR
-- Réservée au propriétaire du projet (exécution dans l'éditeur SQL de Neon).
-- Aucun droit n'est donné au rôle applicatif : impossible depuis l'application.
-- ===========================================================================
create or replace function app.bootstrap_first_admin(p_email text) returns text
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
begin
  if exists (select 1 from app.users where role = 'admin') then
    raise exception 'Un administrateur existe déjà : utilisez app.grant_admin().';
  end if;
  select * into u from app.users where lower(email) = lower(trim(p_email));
  if u.id is null then
    raise exception 'Aucun compte pour %. Créez le compte via l''inscription, connectez-vous une fois, puis réessayez.', p_email;
  end if;
  update app.users set role = 'admin', account_status = 'active' where id = u.id;
  perform app.log_action(null, 'system', 'admin.bootstrap', u.id, jsonb_build_object('email', u.email));
  return 'Administrateur initialisé : ' || u.email;
end $$;

create or replace function app.grant_admin(p_email text, p_grant boolean default true) returns text
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
begin
  select * into u from app.users where lower(email) = lower(trim(p_email));
  if u.id is null then
    raise exception 'Aucun compte pour %', p_email;
  end if;
  if not p_grant and (select count(*) from app.users where role = 'admin' and account_status = 'active') <= 1
     and u.role = 'admin' then
    raise exception 'Impossible de retirer le dernier administrateur actif.';
  end if;
  update app.users set role = case when p_grant then 'admin' else 'user' end where id = u.id;
  perform app.log_action(null, 'system', case when p_grant then 'admin.granted' else 'admin.revoked' end,
    u.id, jsonb_build_object('email', u.email));
  return case when p_grant then 'Rôle admin attribué à ' else 'Rôle admin retiré à ' end || u.email;
end $$;

-- >>>>>>>>>>>>>>>>>>>> 0003_permissions.sql <<<<<<<<<<<<<<<<<<<<
-- =============================================================================
-- FACTURE PRO — 0003 : permissions et RLS
-- Principe du moindre privilège pour le rôle applicatif facturepro_app.
-- =============================================================================

-- Personne d'autre que le propriétaire ne crée d'objets dans app.
revoke all on schema app from public;
grant usage on schema app to facturepro_app;

-- Aucune table n'est accessible par défaut.
revoke all on all tables in schema app from public, facturepro_app;
revoke all on all sequences in schema app from public, facturepro_app;
revoke all on all functions in schema app from public, facturepro_app;

-- ---------------------------------------------------------------------------
-- Données de l'espace client : accès direct, filtré par RLS sur app.user_id.
-- (users, subscriptions, payments, codes, journal : AUCUN accès direct.)
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on app.clients, app.documents, app.document_items to facturepro_app;
grant select, update on app.profiles to facturepro_app;

alter table app.profiles enable row level security;
alter table app.clients enable row level security;
alter table app.documents enable row level security;
alter table app.document_items enable row level security;
-- Tables sensibles : RLS activée sans aucune politique = refus total pour
-- tout rôle non propriétaire, même si un droit était accordé par erreur.
alter table app.users enable row level security;
alter table app.subscriptions enable row level security;
alter table app.subscription_periods enable row level security;
alter table app.subscription_events enable row level security;
alter table app.payments enable row level security;
alter table app.activation_codes enable row level security;
alter table app.code_attempts enable row level security;
alter table app.audit_log enable row level security;
alter table app.settings enable row level security;

drop policy if exists profiles_own on app.profiles;
create policy profiles_own on app.profiles for all to facturepro_app
  using (user_id = app.current_user_id()) with check (user_id = app.current_user_id());

drop policy if exists clients_own on app.clients;
create policy clients_own on app.clients for all to facturepro_app
  using (user_id = app.current_user_id()) with check (user_id = app.current_user_id());

drop policy if exists documents_own on app.documents;
create policy documents_own on app.documents for all to facturepro_app
  using (user_id = app.current_user_id()) with check (user_id = app.current_user_id());

drop policy if exists document_items_own on app.document_items;
create policy document_items_own on app.document_items for all to facturepro_app
  using (exists (select 1 from app.documents d where d.id = document_id and d.user_id = app.current_user_id()))
  with check (exists (select 1 from app.documents d where d.id = document_id and d.user_id = app.current_user_id()));

-- ---------------------------------------------------------------------------
-- Fonctions exposées au serveur Next.js
-- ---------------------------------------------------------------------------
grant execute on function
  app.current_user_id(),
  app.is_admin(),
  app.ensure_user(text, text, text),
  app.my_access(),
  app.declare_payment(text, int, text, text),
  app.redeem_code(text),
  app.my_payments(),
  app.admin_dashboard(),
  app.admin_monthly_stats(int),
  app.admin_payment_methods(),
  app.admin_list_users(text, text, int, int),
  app.admin_user_detail(text),
  app.admin_set_account_status(text, text, text),
  app.admin_grant_subscription(text, int, text),
  app.admin_deactivate_subscription(text, text),
  app.admin_list_subscriptions(text, int, int),
  app.admin_list_payments(text, int, int),
  app.admin_payment_proof(uuid),
  app.admin_validate_payment(uuid),
  app.admin_reject_payment(uuid, text),
  app.admin_generate_codes(int, int, int, text),
  app.admin_revoke_code(uuid),
  app.admin_list_codes(text, int, int),
  app.admin_list_audit(text, text, int, int),
  app.subscription_state(text, timestamptz)
to facturepro_app;

-- NON accordées (propriétaire uniquement) : app.bootstrap_first_admin,
-- app.grant_admin, app._extend_subscription, app.log_action, app.require_*.

-- >>>>>>>>>>>>>>>>>>>> 0004_admin_mfa.sql <<<<<<<<<<<<<<<<<<<<
-- =============================================================================
-- FACTURE PRO — 0004 : double authentification TOTP obligatoire pour l'admin
-- (Google Authenticator, Microsoft Authenticator, Authy… — RFC 6238, SHA-1,
--  6 chiffres, pas de 30 s). Neon Auth ne propose pas encore la 2FA : elle est
-- donc vérifiée ici, DANS la base. Aucune fonction admin ne s'exécute sans une
-- session 2FA valide, même si une vérification côté serveur était oubliée.
-- =============================================================================

create table if not exists app.admin_mfa (
  user_id         text primary key references app.users (id) on delete cascade,
  secret          bytea not null,               -- 20 octets aléatoires
  confirmed_at    timestamptz,                  -- null = enrôlement en cours
  last_used_step  bigint not null default 0,    -- anti-rejeu
  created_at      timestamptz not null default now()
);

create table if not exists app.admin_mfa_sessions (
  token_hash bytea primary key,                 -- sha256 du jeton (jamais stocké en clair)
  user_id    text not null references app.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index if not exists admin_mfa_sessions_user_idx on app.admin_mfa_sessions (user_id, expires_at desc);

create table if not exists app.mfa_attempts (
  id         bigint generated always as identity primary key,
  user_id    text not null references app.users (id) on delete cascade,
  success    boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists mfa_attempts_user_idx on app.mfa_attempts (user_id, created_at desc);

alter table app.admin_mfa enable row level security;
alter table app.admin_mfa_sessions enable row level security;
alter table app.mfa_attempts enable row level security;
revoke all on app.admin_mfa, app.admin_mfa_sessions, app.mfa_attempts from public, facturepro_app;

-- ---------------------------------------------------------------------------
-- Primitives TOTP
-- ---------------------------------------------------------------------------
create or replace function app._base32(p bytea) returns text
language plpgsql immutable as $$
declare
  alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  bits bigint := 0;
  nbits int := 0;
  out text := '';
  i int;
begin
  for i in 0..length(p) - 1 loop
    bits := (bits << 8) | get_byte(p, i);
    nbits := nbits + 8;
    while nbits >= 5 loop
      out := out || substr(alphabet, ((bits >> (nbits - 5)) & 31)::int + 1, 1);
      nbits := nbits - 5;
    end loop;
    bits := bits & ((1::bigint << nbits) - 1);
  end loop;
  if nbits > 0 then
    out := out || substr(alphabet, ((bits << (5 - nbits)) & 31)::int + 1, 1);
  end if;
  return out;
end $$;

-- Code TOTP (6 chiffres) pour un pas de temps donné (RFC 4226 / 6238).
create or replace function app._totp(p_secret bytea, p_step bigint) returns text
language plpgsql immutable set search_path = pg_catalog, app, extensions, public as $$
declare
  h bytea;
  o int;
  bin bigint;
begin
  h := hmac(int8send(p_step), p_secret, 'sha1');
  o := get_byte(h, 19) & 15;
  bin := ((get_byte(h, o) & 127)::bigint << 24)
       | (get_byte(h, o + 1)::bigint << 16)
       | (get_byte(h, o + 2)::bigint << 8)
       |  get_byte(h, o + 3)::bigint;
  return lpad((bin % 1000000)::text, 6, '0');
end $$;

-- ---------------------------------------------------------------------------
-- Contrôle d'accès admin : rôle + session 2FA
-- ---------------------------------------------------------------------------
create or replace function app.require_admin_role() returns app.users
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
begin
  u := app.require_user();
  if u.role <> 'admin' then
    raise exception 'Accès réservé aux administrateurs' using errcode = '42501';
  end if;
  return u;
end $$;

create or replace function app._mfa_session_valid(p_user text) returns boolean
language sql stable security definer set search_path = pg_catalog, app, extensions, public as $$
  select exists (
    select 1 from app.admin_mfa_sessions s
    join app.admin_mfa m on m.user_id = s.user_id and m.confirmed_at is not null
    where s.user_id = p_user
      and s.token_hash = digest(coalesce(nullif(current_setting('app.mfa_token', true), ''), '-'), 'sha256')
      and s.expires_at > now()
      and s.revoked_at is null
  )
$$;

-- Remplace la version de 0002 : désormais la 2FA est exigée pour TOUTE action admin.
create or replace function app.require_admin() returns app.users
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
begin
  u := app.require_admin_role();
  if not app._mfa_session_valid(u.id) then
    raise exception 'MFA_REQUIRED: double authentification requise' using errcode = '42501';
  end if;
  return u;
end $$;

create or replace function app.is_admin() returns boolean
language sql stable security definer set search_path = pg_catalog, app, extensions, public as $$
  select exists (
    select 1 from app.users
    where id = app.current_user_id() and role = 'admin' and account_status = 'active'
  ) and app._mfa_session_valid(app.current_user_id())
$$;

-- État 2FA de l'admin connecté (accessible sans session 2FA, mais avec le rôle).
create or replace function app.admin_mfa_state() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
  m app.admin_mfa;
begin
  u := app.require_admin_role();
  select * into m from app.admin_mfa where user_id = u.id;
  return jsonb_build_object(
    'enrolled', m.confirmed_at is not null,
    'session_valid', app._mfa_session_valid(u.id)
  );
end $$;

-- Démarre l'enrôlement : renvoie l'URI otpauth:// (à afficher en QR code).
-- Impossible si une 2FA confirmée existe déjà (réinitialisation : propriétaire).
create or replace function app.admin_mfa_begin() returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
  v_secret bytea := gen_random_bytes(20);
  v_b32 text;
begin
  u := app.require_admin_role();
  if exists (select 1 from app.admin_mfa where user_id = u.id and confirmed_at is not null) then
    return jsonb_build_object('ok', false, 'error', 'La double authentification est déjà configurée.');
  end if;
  insert into app.admin_mfa (user_id, secret) values (u.id, v_secret)
  on conflict (user_id) do update set secret = excluded.secret, created_at = now(), last_used_step = 0;
  v_b32 := app._base32(v_secret);
  return jsonb_build_object(
    'ok', true,
    'secret', v_b32,
    'otpauth_uri', 'otpauth://totp/FACTURE%20PRO:' || replace(u.email, '@', '%40')
                   || '?secret=' || v_b32 || '&issuer=FACTURE%20PRO&algorithm=SHA1&digits=6&period=30'
  );
end $$;

-- Vérifie un code : confirme l'enrôlement si besoin et ouvre une session 2FA
-- de 12 h. Renvoie le jeton de session UNE seule fois (stocké haché).
-- Les échecs ne lèvent pas d'exception pour que la limitation soit comptée.
create or replace function app.admin_mfa_verify(p_code text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
  m app.admin_mfa;
  v_code text := regexp_replace(coalesce(p_code, ''), '\s', '', 'g');
  v_now_step bigint := floor(extract(epoch from now()) / 30)::bigint;
  v_step bigint;
  v_match bigint := null;
  v_recent int;
  v_token text;
  v_first boolean;
begin
  u := app.require_admin_role();
  perform pg_advisory_xact_lock(hashtext('mfa:' || u.id));

  select count(*) into v_recent from app.mfa_attempts
   where user_id = u.id and not success and created_at > now() - interval '15 minutes';
  if v_recent >= 5 then
    return jsonb_build_object('ok', false, 'rate_limited', true,
      'error', 'Trop de codes erronés. Réessayez dans 15 minutes.');
  end if;

  select * into m from app.admin_mfa where user_id = u.id for update;
  if m.user_id is null then
    return jsonb_build_object('ok', false, 'error', 'Configurez d''abord la double authentification.');
  end if;

  if v_code ~ '^\d{6}$' then
    for v_step in v_now_step - 1 .. v_now_step + 1 loop
      if app._totp(m.secret, v_step) = v_code and v_step > m.last_used_step then
        v_match := v_step;
        exit;
      end if;
    end loop;
  end if;

  if v_match is null then
    insert into app.mfa_attempts (user_id, success) values (u.id, false);
    return jsonb_build_object('ok', false, 'error', 'Code incorrect ou déjà utilisé.');
  end if;

  v_first := m.confirmed_at is null;
  update app.admin_mfa set last_used_step = v_match,
         confirmed_at = coalesce(confirmed_at, now())
   where user_id = u.id;
  insert into app.mfa_attempts (user_id, success) values (u.id, true);

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into app.admin_mfa_sessions (token_hash, user_id, expires_at)
  values (digest(v_token, 'sha256'), u.id, now() + interval '12 hours');

  perform app.log_action(u.id, 'admin', case when v_first then 'admin.mfa_enrolled' else 'admin.mfa_verified' end,
    u.id, '{}'::jsonb);
  return jsonb_build_object('ok', true, 'token', v_token, 'expires_at', now() + interval '12 hours');
end $$;

-- Déconnexion admin : révoque la session 2FA courante.
create or replace function app.admin_mfa_logout() returns void
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
begin
  update app.admin_mfa_sessions set revoked_at = now()
   where token_hash = digest(coalesce(nullif(current_setting('app.mfa_token', true), ''), '-'), 'sha256')
     and user_id = app.current_user_id() and revoked_at is null;
end $$;

-- Propriétaire uniquement : réinitialiser la 2FA d'un admin (téléphone perdu).
create or replace function app.reset_admin_mfa(p_email text) returns text
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
begin
  select * into u from app.users where lower(email) = lower(trim(p_email));
  if u.id is null then
    raise exception 'Aucun compte pour %', p_email;
  end if;
  delete from app.admin_mfa where user_id = u.id;
  update app.admin_mfa_sessions set revoked_at = now() where user_id = u.id and revoked_at is null;
  perform app.log_action(null, 'system', 'admin.mfa_reset', u.id, jsonb_build_object('email', u.email));
  return '2FA réinitialisée pour ' || u.email || ' : un nouvel enrôlement sera demandé à la prochaine connexion.';
end $$;

-- Retirer l'admin révoque aussi ses sessions 2FA.
create or replace function app.grant_admin(p_email text, p_grant boolean default true) returns text
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
begin
  select * into u from app.users where lower(email) = lower(trim(p_email));
  if u.id is null then
    raise exception 'Aucun compte pour %', p_email;
  end if;
  if not p_grant and u.role = 'admin'
     and (select count(*) from app.users where role = 'admin' and account_status = 'active') <= 1 then
    raise exception 'Impossible de retirer le dernier administrateur actif.';
  end if;
  update app.users set role = case when p_grant then 'admin' else 'user' end where id = u.id;
  if not p_grant then
    update app.admin_mfa_sessions set revoked_at = now() where user_id = u.id and revoked_at is null;
  end if;
  perform app.log_action(null, 'system', case when p_grant then 'admin.granted' else 'admin.revoked' end,
    u.id, jsonb_build_object('email', u.email));
  return case when p_grant then 'Rôle admin attribué à ' else 'Rôle admin retiré à ' end || u.email;
end $$;

revoke all on function app._base32(bytea), app._totp(bytea, bigint), app.require_admin_role(),
  app._mfa_session_valid(text), app.reset_admin_mfa(text), app.grant_admin(text, boolean)
  from public, facturepro_app;
grant execute on function app.admin_mfa_state(), app.admin_mfa_begin(), app.admin_mfa_verify(text),
  app.admin_mfa_logout(), app.is_admin() to facturepro_app;

-- >>>>>>>>>>>>>>>>>>>> 0005_media_and_auth_security.sql <<<<<<<<<<<<<<<<<<<<
-- =============================================================================
-- FACTURE PRO — 0005 : fichiers Cloudinary + surveillance des connexions
-- Migration additive : aucune table ni donnée existante n'est supprimée.
-- Les fichiers binaires ne sont JAMAIS stockés dans Neon : seulement leurs
-- références Cloudinary (public_id, URL, format, taille).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Paramètres configurables (modifiables par le propriétaire dans app.settings)
-- ---------------------------------------------------------------------------
insert into app.settings (key, value) values
  ('auth_window_minutes', '15'),            -- fenêtre d'observation des échecs
  ('auth_max_failures_email', '5'),         -- échecs avant blocage temporaire du compte
  ('auth_lock_minutes', '15'),              -- durée du blocage temporaire
  ('auth_lock_minutes_repeat', '60'),       -- durée si blocages répétés (24 h)
  ('auth_max_failures_ip', '30'),           -- échecs depuis une IP avant blocage de l'IP
  ('auth_ip_distinct_emails', '6'),         -- comptes différents visés depuis une IP
  ('auth_global_failure_alert', '100'),     -- échecs plateforme / fenêtre => alerte
  ('reset_max_per_email_hour', '3'),
  ('reset_max_per_ip_hour', '10'),
  ('auth_events_retention_days', '180'),
  ('auth_unknown_email_retention_days', '30'),
  ('media_max_photos_per_user', '20'),
  ('security_pepper', to_jsonb(encode(extensions.gen_random_bytes(32), 'hex')))
on conflict (key) do nothing;

create or replace function app._setting_int(p_key text, p_default int) returns int
language sql stable security definer set search_path = pg_catalog, app as $$
  select coalesce((select (value #>> '{}')::int from app.settings where key = p_key), p_default)
$$;

-- Empreinte d'e-mail (HMAC-SHA256 avec un secret propre à la base) : permet de
-- regrouper les tentatives sans conserver l'adresse en clair pour les e-mails inconnus.
create or replace function app._email_hash(p_email text) returns bytea
language sql stable security definer set search_path = pg_catalog, app, extensions, public as $$
  select case when coalesce(trim(p_email), '') = '' then null else
    hmac(lower(trim(p_email)), (select value #>> '{}' from app.settings where key = 'security_pepper'), 'sha256') end
$$;

create or replace function app._mask_email(p_email text) returns text
language sql immutable as $$
  select case
    when p_email is null or position('@' in p_email) < 2 then null
    else left(lower(trim(p_email)), 1) || '***@' || split_part(lower(trim(p_email)), '@', 2)
  end
$$;

create or replace function app._safe_inet(p_ip text) returns inet
language plpgsql immutable as $$
begin
  if p_ip is null or length(p_ip) > 45 then return null; end if;
  return p_ip::inet;
exception when others then
  return null;
end $$;

-- =============================================================================
-- PARTIE A — FICHIERS (Cloudinary)
-- =============================================================================
create table if not exists app.media_files (
  id            uuid primary key default gen_random_uuid(),
  user_id       text not null references app.users (id) on delete cascade,
  kind          text not null check (kind in ('logo', 'photo', 'payment_proof')),
  public_id     text not null unique,
  resource_type text not null default 'image' check (resource_type in ('image')),
  delivery_type text not null check (delivery_type in ('upload', 'authenticated')),
  secure_url    text not null check (secure_url like 'https://res.cloudinary.com/%'),
  format        text not null check (format in ('png', 'jpg', 'webp', 'pdf')),
  bytes         int check (bytes > 0 and bytes <= 5242880),
  width         int,
  height        int,
  version       bigint,
  status        text not null default 'active'
                check (status in ('active', 'delete_pending', 'deleted')),
  created_at    timestamptz not null default now(),
  replaced_at   timestamptz,
  deleted_at    timestamptz,
  constraint media_kind_delivery check (
    (kind = 'payment_proof' and delivery_type = 'authenticated')
 or (kind in ('logo', 'photo') and delivery_type = 'upload' and format <> 'pdf')
  )
);
create unique index if not exists media_one_active_logo on app.media_files (user_id)
  where kind = 'logo' and status = 'active';
create index if not exists media_user_kind_idx on app.media_files (user_id, kind, status, created_at desc);
create index if not exists media_pending_idx on app.media_files (status, replaced_at) where status = 'delete_pending';
alter table app.media_files enable row level security;
revoke all on app.media_files from public, facturepro_app;

create or replace function app._media_folder(p_kind text) returns text
language sql immutable as $$
  select case p_kind when 'logo' then 'logos' when 'photo' then 'photos' when 'payment_proof' then 'payment-proofs' end
$$;

-- Enregistre un fichier envoyé par le serveur. Le public_id DOIT être dans le
-- dossier de l'utilisateur connecté (impossible d'enregistrer le fichier d'un autre).
-- Pour un logo : l'ancien passe en « delete_pending » et son public_id est renvoyé
-- pour suppression APRÈS la mise à jour réussie de la référence.
create or replace function app.media_register(
  p_kind text, p_public_id text, p_secure_url text, p_format text,
  p_bytes int, p_width int, p_height int, p_version bigint
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
  v_prefix text;
  v_id uuid;
  v_old text[] := '{}';
  v_count int;
begin
  u := app.require_user();
  if p_kind not in ('logo', 'photo', 'payment_proof') then
    return jsonb_build_object('ok', false, 'error', 'Type de fichier invalide.');
  end if;
  v_prefix := 'facture-pro/users/' || u.id || '/' || app._media_folder(p_kind) || '/';
  if p_public_id is null or left(p_public_id, length(v_prefix)) <> v_prefix
     or substr(p_public_id, length(v_prefix) + 1) !~ '^[A-Za-z0-9_-]{8,64}$' then
    return jsonb_build_object('ok', false, 'error', 'Emplacement de fichier non autorisé.');
  end if;

  perform pg_advisory_xact_lock(hashtext('media:' || u.id || ':' || p_kind));

  if p_kind = 'photo' then
    select count(*) into v_count from app.media_files
     where user_id = u.id and kind = 'photo' and status = 'active';
    if v_count >= app._setting_int('media_max_photos_per_user', 20) then
      return jsonb_build_object('ok', false, 'error', 'Nombre maximal de photos atteint.');
    end if;
  end if;

  if p_kind = 'logo' then
    with old as (
      update app.media_files set status = 'delete_pending', replaced_at = now()
       where user_id = u.id and kind = 'logo' and status = 'active'
      returning public_id
    ) select coalesce(array_agg(public_id), '{}') into v_old from old;
  end if;

  insert into app.media_files (user_id, kind, public_id, delivery_type, secure_url, format, bytes, width, height, version)
  values (u.id, p_kind, p_public_id,
          case when p_kind = 'payment_proof' then 'authenticated' else 'upload' end,
          p_secure_url, p_format, p_bytes, p_width, p_height, p_version)
  returning id into v_id;

  if p_kind = 'logo' then
    update app.profiles set logo_pathname = p_public_id, updated_at = now() where user_id = u.id;
  end if;

  return jsonb_build_object('ok', true, 'media_id', v_id, 'to_delete', to_jsonb(v_old));
end $$;

-- Retire le logo (ou une photo) de l'utilisateur connecté : la référence est
-- retirée immédiatement, le fichier Cloudinary est supprimé ensuite.
create or replace function app.media_remove(p_kind text, p_media_id uuid default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
  v_public text;
begin
  u := app.require_user();
  if p_kind = 'logo' then
    update app.media_files set status = 'delete_pending', replaced_at = now()
     where user_id = u.id and kind = 'logo' and status = 'active'
    returning public_id into v_public;
    update app.profiles set logo_pathname = null, updated_at = now() where user_id = u.id;
  elsif p_kind = 'photo' then
    update app.media_files set status = 'delete_pending', replaced_at = now()
     where id = p_media_id and user_id = u.id and kind = 'photo' and status = 'active'
    returning public_id into v_public;
  elsif p_kind = 'payment_proof' then
    -- Uniquement une preuve qui n'a PAS été rattachée à une déclaration (échec de déclaration).
    update app.media_files m set status = 'delete_pending', replaced_at = now()
     where m.id = p_media_id and m.user_id = u.id and m.kind = 'payment_proof' and m.status = 'active'
       and not exists (select 1 from app.payments pay where pay.proof_pathname = m.public_id)
    returning m.public_id into v_public;
  else
    return jsonb_build_object('ok', false, 'error', 'Suppression non autorisée.');
  end if;
  if v_public is null then
    return jsonb_build_object('ok', false, 'error', 'Fichier introuvable.');
  end if;
  return jsonb_build_object('ok', true, 'to_delete', v_public);
end $$;

-- Confirme la suppression Cloudinary. Ne peut agir QUE sur un fichier déjà
-- retiré (delete_pending) et non référencé : un fichier actif n'est jamais supprimé.
create or replace function app.media_mark_deleted(p_public_id text) returns boolean
language sql security definer set search_path = pg_catalog, app as $$
  with d as (
    update app.media_files m set status = 'deleted', deleted_at = now()
     where m.public_id = p_public_id and m.status = 'delete_pending'
       and not exists (select 1 from app.profiles p where p.logo_pathname = m.public_id)
       and not exists (select 1 from app.payments pay where pay.proof_pathname = m.public_id)
    returning 1
  ) select exists (select 1 from d)
$$;

-- Fichiers à supprimer (reprise automatique après un échec Cloudinary, via la tâche planifiée).
create or replace function app.media_pending_deletions(p_limit int default 20)
returns table (public_id text, delivery_type text)
language sql stable security definer set search_path = pg_catalog, app as $$
  select m.public_id, m.delivery_type from app.media_files m
   where m.status = 'delete_pending' and m.replaced_at < now() - interval '5 minutes'
     and not exists (select 1 from app.profiles p where p.logo_pathname = m.public_id)
     and not exists (select 1 from app.payments pay where pay.proof_pathname = m.public_id)
   order by m.replaced_at limit least(greatest(p_limit, 1), 50)
$$;

create or replace function app.media_current_logo() returns jsonb
language sql stable security definer set search_path = pg_catalog, app as $$
  select (select jsonb_build_object('id', id, 'public_id', public_id, 'secure_url', secure_url, 'format', format,
            'width', width, 'height', height, 'version', version, 'created_at', created_at)
          from app.media_files
          where user_id = app.current_user_id() and kind = 'logo' and status = 'active')
$$;

create or replace function app.my_media(p_kind text) returns table (
  id uuid, public_id text, secure_url text, format text, width int, height int, version bigint, bytes int, created_at timestamptz
)
language plpgsql stable security definer set search_path = pg_catalog, app as $$
declare
  u app.users;
begin
  u := app.require_user();
  if p_kind not in ('logo', 'photo') then raise exception 'Type invalide'; end if;
  return query select m.id, m.public_id, m.secure_url, m.format, m.width, m.height, m.version, m.bytes, m.created_at
    from app.media_files m where m.user_id = u.id and m.kind = p_kind and m.status = 'active'
    order by m.created_at desc;
end $$;

-- Déclaration de paiement : la preuve doit être un fichier Cloudinary privé de
-- l'utilisateur, déjà enregistré (remplace la version Vercel Blob de 0002).
create or replace function app.declare_payment(
  p_method text, p_amount int, p_reference text, p_proof_pathname text
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
  v_price int := app.price_fcfa();
  v_id uuid;
  v_pending int;
begin
  u := app.require_user();
  if p_method not in ('flooz', 'tmoney') then
    return jsonb_build_object('ok', false, 'error', 'Moyen de paiement invalide (Flooz ou TMoney).');
  end if;
  if p_amount is null or p_amount < v_price or p_amount % v_price <> 0 or p_amount > v_price * 12 then
    return jsonb_build_object('ok', false, 'error',
      format('Le montant doit être un multiple de %s FCFA (1 à 12 mois).', v_price));
  end if;
  if p_proof_pathname is not null and not exists (
       select 1 from app.media_files
        where public_id = p_proof_pathname and user_id = u.id and kind = 'payment_proof' and status = 'active') then
    return jsonb_build_object('ok', false, 'error', 'Preuve de paiement invalide.');
  end if;
  select count(*) into v_pending from app.payments where user_id = u.id and status = 'pending';
  if v_pending >= 3 then
    return jsonb_build_object('ok', false, 'error', 'Vous avez déjà 3 paiements en attente de vérification.');
  end if;
  begin
    insert into app.payments (user_id, method, amount_declared, months, reference, proof_pathname)
    values (u.id, p_method, p_amount, p_amount / v_price, nullif(trim(p_reference), ''), p_proof_pathname)
    returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Cette référence de transaction a déjà été déclarée.');
  end;
  perform app.log_action(u.id, 'user', 'payment.declared', u.id,
    jsonb_build_object('payment_id', v_id, 'method', p_method, 'amount', p_amount));
  return jsonb_build_object('ok', true, 'payment_id', v_id);
end $$;

-- Preuve pour l'admin : identifiants nécessaires à une URL signée à durée limitée.
-- (Nouvelle fonction : app.admin_payment_proof de 0002 reste en place, inutilisée.)
create or replace function app.admin_payment_proof_file(p_payment uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  r jsonb;
begin
  perform app.require_admin();
  select jsonb_build_object('public_id', m.public_id, 'format', m.format, 'delivery_type', m.delivery_type)
    into r
    from app.payments p join app.media_files m on m.public_id = p.proof_pathname
   where p.id = p_payment;
  return r;
end $$;

-- =============================================================================
-- PARTIE B — SURVEILLANCE DES CONNEXIONS
-- =============================================================================
create table if not exists app.auth_events (
  id              bigint generated always as identity primary key,
  event_ref       uuid not null default gen_random_uuid() unique,
  created_at      timestamptz not null default now(),
  event_type      text not null check (event_type in (
                    'login_success', 'login_failure', 'logout', 'signup', 'signup_failure',
                    'password_reset_request', 'password_reset_completed',
                    'account_locked', 'suspicious_activity')),
  result          text not null check (result in ('success', 'failure', 'blocked', 'info')),
  failure_reason  text check (failure_reason in (
                    'invalid_password', 'unknown_email', 'rate_limited', 'locked',
                    'provider_error', 'validation', 'email_taken', 'invalid_token')),
  method          text check (method in ('password', 'oauth', 'system')),
  user_id         text,
  email           text,          -- en clair UNIQUEMENT si le compte existe
  email_masked    text,
  email_hash      bytea,
  ip              inet,
  user_agent      text check (char_length(user_agent) <= 400),
  browser         text check (char_length(browser) <= 40),
  os              text check (char_length(os) <= 40),
  device          text check (device in ('mobile', 'tablet', 'desktop', 'bot', 'unknown')),
  session_ref     text check (char_length(session_ref) <= 64),  -- empreinte, jamais le jeton
  retention_class text not null default 'standard' check (retention_class in ('standard', 'short')),
  details         jsonb not null default '{}'::jsonb
);
create index if not exists auth_events_created_idx on app.auth_events (created_at desc);
create index if not exists auth_events_type_idx on app.auth_events (event_type, created_at desc);
create index if not exists auth_events_email_idx on app.auth_events (email_hash, created_at desc);
create index if not exists auth_events_ip_idx on app.auth_events (ip, created_at desc);
create index if not exists auth_events_user_idx on app.auth_events (user_id, created_at desc);

create table if not exists app.auth_lockouts (
  id           bigint generated always as identity primary key,
  scope        text not null check (scope in ('email', 'ip')),
  lock_key     text not null,          -- empreinte e-mail (hex) ou IP
  email_masked text,
  locked_until timestamptz not null,
  reason       text not null,
  created_at   timestamptz not null default now(),
  lifted_at    timestamptz,
  lifted_by    text
);
create index if not exists auth_lockouts_key_idx on app.auth_lockouts (scope, lock_key, locked_until desc);

create table if not exists app.security_alerts (
  id              bigint generated always as identity primary key,
  kind            text not null check (kind in ('failure_spike', 'credential_stuffing', 'ip_bruteforce',
                                                'account_targeted', 'reset_abuse')),
  severity        text not null check (severity in ('medium', 'high')),
  fingerprint     text not null,
  status          text not null default 'open' check (status in ('open', 'acknowledged')),
  first_seen      timestamptz not null default now(),
  last_seen       timestamptz not null default now(),
  occurrences     int not null default 1,
  details         jsonb not null default '{}'::jsonb,
  acknowledged_by text,
  acknowledged_at timestamptz
);
create unique index if not exists security_alerts_open_fp on app.security_alerts (fingerprint) where status = 'open';
create index if not exists security_alerts_status_idx on app.security_alerts (status, last_seen desc);

create table if not exists app.auth_seen_sessions (
  session_ref text primary key,
  user_id     text not null,
  created_at  timestamptz not null default now()
);

alter table app.auth_events enable row level security;
alter table app.auth_lockouts enable row level security;
alter table app.security_alerts enable row level security;
alter table app.auth_seen_sessions enable row level security;
revoke all on app.auth_events, app.auth_lockouts, app.security_alerts, app.auth_seen_sessions
  from public, facturepro_app;

-- Journal non modifiable ; suppression autorisée uniquement par la purge.
create or replace function app.auth_events_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and current_setting('app.purge', true) = 'on' then
    return old;
  end if;
  raise exception 'Journal des connexions non modifiable (% interdit)', tg_op using errcode = 'insufficient_privilege';
end $$;
drop trigger if exists auth_events_immutable on app.auth_events;
create trigger auth_events_immutable before update or delete on app.auth_events
  for each row execute function app.auth_events_guard();

-- Compte existant ? (miroir applicatif, puis table Neon Auth si présente)
create or replace function app._account_exists(p_email text) returns text
language plpgsql stable security definer set search_path = pg_catalog, app as $$
declare
  v text;
begin
  select id into v from app.users where lower(email) = lower(trim(p_email));
  if v is not null then return v; end if;
  if to_regclass('neon_auth."user"') is not null then
    begin
      execute 'select id::text from neon_auth."user" where lower(email) = lower(trim($1)) limit 1' into v using p_email;
    exception when others then
      v := null;  -- format interne Neon Auth différent : on s'en tient au miroir applicatif
    end;
  end if;
  return v;
end $$;

create or replace function app._raise_alert(p_kind text, p_severity text, p_fingerprint text, p_details jsonb) returns void
language plpgsql security definer set search_path = pg_catalog, app as $$
begin
  -- Un même incident (même empreinte, alerte encore ouverte) incrémente l'alerte existante.
  update app.security_alerts
     set occurrences = occurrences + 1, last_seen = now(), details = details || p_details
   where fingerprint = p_fingerprint and status = 'open';
  if not found then
    insert into app.security_alerts (kind, severity, fingerprint, details)
    values (p_kind, p_severity, p_fingerprint, p_details)
    on conflict (fingerprint) where status = 'open'
    do update set occurrences = app.security_alerts.occurrences + 1, last_seen = now();
  end if;
end $$;

create or replace function app._active_lock(p_scope text, p_key text) returns timestamptz
language sql stable security definer set search_path = pg_catalog, app as $$
  select max(locked_until) from app.auth_lockouts
   where scope = p_scope and lock_key = p_key and locked_until > now() and lifted_at is null
$$;

-- Vérification AVANT d'appeler Neon Auth : blocage temporaire et temporisation.
create or replace function app.auth_check(p_email text, p_ip text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  v_hash bytea := app._email_hash(p_email);
  v_ip inet := app._safe_inet(p_ip);
  v_win interval := make_interval(mins => app._setting_int('auth_window_minutes', 15));
  v_lock timestamptz;
  v_lock_ip timestamptz;
  v_fail_email int := 0;
  v_fail_ip int := 0;
  v_delay int := 0;
begin
  if v_hash is not null then
    v_lock := app._active_lock('email', encode(v_hash, 'hex'));
    select count(*) into v_fail_email from app.auth_events
     where email_hash = v_hash and event_type = 'login_failure'
       and failure_reason in ('invalid_password', 'unknown_email') and created_at > now() - v_win;
  end if;
  if v_ip is not null then
    v_lock_ip := app._active_lock('ip', host(v_ip));
    select count(*) into v_fail_ip from app.auth_events
     where ip = v_ip and event_type = 'login_failure'
       and failure_reason in ('invalid_password', 'unknown_email') and created_at > now() - v_win;
  end if;
  if coalesce(v_lock, v_lock_ip) is not null then
    return jsonb_build_object('allowed', false,
      'retry_after_seconds', ceil(extract(epoch from (greatest(v_lock, v_lock_ip) - now())))::int);
  end if;
  -- Temporisation progressive : 0,5 s, 1 s, 2 s, 4 s… (plafond 8 s)
  if v_fail_email >= 2 then v_delay := least(8000, 500 * (2 ^ (v_fail_email - 2))::int); end if;
  if v_fail_ip >= 10 then v_delay := greatest(v_delay, least(8000, 250 * (v_fail_ip - 9))); end if;
  return jsonb_build_object('allowed', true, 'delay_ms', v_delay);
end $$;

-- Enregistre un événement (appelé par le serveur, jamais par le navigateur) et
-- applique les règles de détection. Ne stocke ni mot de passe, ni code, ni jeton.
create or replace function app.auth_record(
  p_event_type text, p_result text, p_failure_reason text, p_method text, p_email text,
  p_ip text, p_user_agent text, p_browser text, p_os text, p_device text,
  p_session_ref text, p_details jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  v_hash bytea := app._email_hash(p_email);
  v_ip inet := app._safe_inet(p_ip);
  v_user text;
  v_reason text := p_failure_reason;
  v_known boolean;
  v_win interval := make_interval(mins => app._setting_int('auth_window_minutes', 15));
  v_fail int;
  v_locks_24h int;
  v_lock_until timestamptz;
  v_distinct int;
  v_global int;
  v_locked boolean := false;
  v_details jsonb := coalesce(p_details, '{}'::jsonb) - 'password' - 'token' - 'code' - 'otp' - 'secret';
begin
  if p_email is not null then
    v_user := app._account_exists(p_email);
  end if;
  v_known := v_user is not null;
  -- Distinction mot de passe incorrect / e-mail inexistant (jamais révélée à l'utilisateur).
  if p_event_type = 'login_failure' and v_reason in ('invalid_password', 'unknown_email') then
    v_reason := case when v_known then 'invalid_password' else 'unknown_email' end;
  end if;

  if v_hash is not null then
    perform pg_advisory_xact_lock(hashtext('auth:' || encode(v_hash, 'hex')));
  end if;

  insert into app.auth_events (event_type, result, failure_reason, method, user_id, email, email_masked,
    email_hash, ip, user_agent, browser, os, device, session_ref, retention_class, details)
  values (p_event_type, p_result, v_reason, p_method, v_user,
    case when v_known then lower(trim(p_email)) end, app._mask_email(p_email), v_hash, v_ip,
    left(p_user_agent, 400), left(p_browser, 40), left(p_os, 40),
    case when p_device in ('mobile', 'tablet', 'desktop', 'bot') then p_device else 'unknown' end,
    left(p_session_ref, 64), case when p_email is not null and not v_known then 'short' else 'standard' end,
    v_details);

  if p_event_type <> 'login_failure' or v_reason not in ('invalid_password', 'unknown_email') then
    return jsonb_build_object('locked', false);
  end if;

  -- 1) Trop d'échecs sur un même e-mail => blocage TEMPORAIRE de cet e-mail.
  if v_hash is not null and app._active_lock('email', encode(v_hash, 'hex')) is null then
    select count(*) into v_fail from app.auth_events
     where email_hash = v_hash and event_type = 'login_failure'
       and failure_reason in ('invalid_password', 'unknown_email') and created_at > now() - v_win;
    if v_fail >= app._setting_int('auth_max_failures_email', 5) then
      select count(*) into v_locks_24h from app.auth_lockouts
       where scope = 'email' and lock_key = encode(v_hash, 'hex') and created_at > now() - interval '24 hours';
      v_lock_until := now() + make_interval(mins => case when v_locks_24h >= 2
        then app._setting_int('auth_lock_minutes_repeat', 60) else app._setting_int('auth_lock_minutes', 15) end);
      insert into app.auth_lockouts (scope, lock_key, email_masked, locked_until, reason)
      values ('email', encode(v_hash, 'hex'), app._mask_email(p_email), v_lock_until, 'failures');
      insert into app.auth_events (event_type, result, failure_reason, method, user_id, email, email_masked,
        email_hash, ip, retention_class, details)
      values ('account_locked', 'blocked', 'rate_limited', 'system', v_user,
        case when v_known then lower(trim(p_email)) end, app._mask_email(p_email), v_hash, v_ip,
        case when v_known then 'standard' else 'short' end,
        jsonb_build_object('failures', v_fail, 'locked_until', v_lock_until));
      v_locked := true;
      if v_locks_24h + 1 >= 3 then
        perform app._raise_alert('account_targeted', 'high', 'account:' || encode(v_hash, 'hex'),
          jsonb_build_object('email', app._mask_email(p_email), 'locks_24h', v_locks_24h + 1));
      end if;
    end if;
  end if;

  if v_ip is not null and app._active_lock('ip', host(v_ip)) is null then
    -- 2) Plusieurs comptes visés depuis la même IP => activité suspecte.
    select count(distinct email_hash) into v_distinct from app.auth_events
     where ip = v_ip and event_type = 'login_failure'
       and failure_reason in ('invalid_password', 'unknown_email') and created_at > now() - v_win;
    if v_distinct >= app._setting_int('auth_ip_distinct_emails', 6) then
      insert into app.auth_lockouts (scope, lock_key, locked_until, reason)
      values ('ip', host(v_ip), now() + make_interval(mins => 2 * app._setting_int('auth_lock_minutes', 15)), 'multi_accounts');
      insert into app.auth_events (event_type, result, failure_reason, method, ip, details)
      values ('suspicious_activity', 'blocked', 'rate_limited', 'system', v_ip,
        jsonb_build_object('rule', 'multi_accounts', 'distinct_accounts', v_distinct));
      perform app._raise_alert('credential_stuffing', 'high', 'ip:' || host(v_ip),
        jsonb_build_object('ip', host(v_ip), 'distinct_accounts', v_distinct));
    else
      -- 3) Volume d'échecs anormal depuis une IP.
      select count(*) into v_fail from app.auth_events
       where ip = v_ip and event_type = 'login_failure'
         and failure_reason in ('invalid_password', 'unknown_email') and created_at > now() - v_win;
      if v_fail >= app._setting_int('auth_max_failures_ip', 30) then
        insert into app.auth_lockouts (scope, lock_key, locked_until, reason)
        values ('ip', host(v_ip), now() + make_interval(mins => app._setting_int('auth_lock_minutes', 15)), 'ip_failures');
        insert into app.auth_events (event_type, result, failure_reason, method, ip, details)
        values ('suspicious_activity', 'blocked', 'rate_limited', 'system', v_ip,
          jsonb_build_object('rule', 'ip_failures', 'failures', v_fail));
        perform app._raise_alert('ip_bruteforce', 'medium', 'ip:' || host(v_ip) || ':bf',
          jsonb_build_object('ip', host(v_ip), 'failures', v_fail));
      end if;
    end if;
  end if;

  -- 4) Pic global d'échecs sur la plateforme.
  select count(*) into v_global from app.auth_events
   where event_type = 'login_failure' and failure_reason in ('invalid_password', 'unknown_email')
     and created_at > now() - v_win;
  if v_global >= app._setting_int('auth_global_failure_alert', 100) then
    perform app._raise_alert('failure_spike', 'medium', 'global',
      jsonb_build_object('failures_in_window', v_global));
  end if;

  return jsonb_build_object('locked', v_locked);
end $$;

-- Demande de réinitialisation : limitée par e-mail et par IP, toujours journalisée.
create or replace function app.auth_reset_request(
  p_email text, p_ip text, p_user_agent text, p_browser text, p_os text, p_device text
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  v_hash bytea := app._email_hash(p_email);
  v_ip inet := app._safe_inet(p_ip);
  v_by_email int := 0;
  v_by_ip int := 0;
  v_allowed boolean;
  v_user text := app._account_exists(p_email);
  v_blocked_ip int;
begin
  if v_hash is null then
    return jsonb_build_object('allowed', false);
  end if;
  select count(*) into v_by_email from app.auth_events
   where email_hash = v_hash and event_type = 'password_reset_request' and result = 'success'
     and created_at > now() - interval '1 hour';
  if v_ip is not null then
    select count(*) into v_by_ip from app.auth_events
     where ip = v_ip and event_type = 'password_reset_request' and result = 'success'
       and created_at > now() - interval '1 hour';
  end if;
  v_allowed := v_by_email < app._setting_int('reset_max_per_email_hour', 3)
           and v_by_ip < app._setting_int('reset_max_per_ip_hour', 10);
  insert into app.auth_events (event_type, result, failure_reason, method, user_id, email, email_masked,
    email_hash, ip, user_agent, browser, os, device, retention_class)
  values ('password_reset_request', case when v_allowed then 'success' else 'blocked' end,
    case when v_allowed then null else 'rate_limited' end, 'password', v_user,
    case when v_user is not null then lower(trim(p_email)) end, app._mask_email(p_email), v_hash, v_ip,
    left(p_user_agent, 400), left(p_browser, 40), left(p_os, 40),
    case when p_device in ('mobile', 'tablet', 'desktop', 'bot') then p_device else 'unknown' end,
    case when v_user is null then 'short' else 'standard' end);
  if not v_allowed and v_ip is not null then
    select count(*) into v_blocked_ip from app.auth_events
     where ip = v_ip and event_type = 'password_reset_request' and result = 'blocked'
       and created_at > now() - interval '1 hour';
    if v_blocked_ip >= 10 then
      perform app._raise_alert('reset_abuse', 'medium', 'reset:' || host(v_ip),
        jsonb_build_object('ip', host(v_ip), 'blocked_requests_1h', v_blocked_ip));
    end if;
  end if;
  return jsonb_build_object('allowed', v_allowed);
end $$;

-- Miroir du compte + première vue d'une session (connexion Google notamment,
-- qui ne passe pas par les actions serveur de l'application).
create or replace function app.ensure_user_session(
  p_id text, p_email text, p_name text, p_session_ref text,
  p_ip text, p_user_agent text, p_browser text, p_os text, p_device text
) returns app.users
language plpgsql security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  u app.users;
  v_new int := 0;
begin
  u := app.ensure_user(p_id, p_email, p_name);
  if p_session_ref is not null and length(p_session_ref) between 16 and 64 then
    insert into app.auth_seen_sessions (session_ref, user_id) values (p_session_ref, u.id)
    on conflict (session_ref) do nothing;
    get diagnostics v_new = row_count;
    if v_new > 0 and not exists (
      select 1 from app.auth_events where user_id = u.id and event_type = 'login_success'
        and created_at > now() - interval '2 minutes') then
      insert into app.auth_events (event_type, result, method, user_id, email, email_masked, email_hash,
        ip, user_agent, browser, os, device, session_ref, details)
      values ('login_success', 'success', 'oauth', u.id, u.email, app._mask_email(u.email), app._email_hash(u.email),
        app._safe_inet(p_ip), left(p_user_agent, 400), left(p_browser, 40), left(p_os, 40),
        case when p_device in ('mobile', 'tablet', 'desktop', 'bot') then p_device else 'unknown' end,
        p_session_ref, jsonb_build_object('source', 'new_session'));
    end if;
  end if;
  return u;
end $$;

-- Purge automatique (tâche planifiée) : durées configurables dans app.settings.
create or replace function app.purge_security_logs() returns jsonb
language plpgsql security definer set search_path = pg_catalog, app as $$
declare
  v_events int; v_short int; v_locks int; v_sessions int; v_attempts int; v_alerts int;
begin
  perform set_config('app.purge', 'on', true);
  delete from app.auth_events where retention_class = 'standard'
     and created_at < now() - make_interval(days => app._setting_int('auth_events_retention_days', 180));
  get diagnostics v_events = row_count;
  delete from app.auth_events where retention_class = 'short'
     and created_at < now() - make_interval(days => app._setting_int('auth_unknown_email_retention_days', 30));
  get diagnostics v_short = row_count;
  delete from app.auth_lockouts where locked_until < now() - interval '30 days';
  get diagnostics v_locks = row_count;
  delete from app.auth_seen_sessions where created_at < now() - interval '60 days';
  get diagnostics v_sessions = row_count;
  delete from app.code_attempts where created_at < now() - interval '30 days';
  get diagnostics v_attempts = row_count;
  delete from app.mfa_attempts where created_at < now() - interval '30 days';
  delete from app.security_alerts where status = 'acknowledged' and acknowledged_at < now() - interval '180 days';
  get diagnostics v_alerts = row_count;
  perform set_config('app.purge', 'off', true);
  return jsonb_build_object('auth_events', v_events, 'auth_events_unknown_email', v_short, 'lockouts', v_locks,
    'sessions', v_sessions, 'code_attempts', v_attempts, 'alerts', v_alerts, 'ran_at', now());
end $$;

-- ---------------------------------------------------------------------------
-- API administrateur (rôle admin + 2FA exigés)
-- ---------------------------------------------------------------------------
create or replace function app.admin_security_overview() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, app as $$
declare
  r jsonb;
begin
  perform app.require_admin();
  select jsonb_build_object(
    'attempts_today', (select count(*) from app.auth_events
        where event_type in ('login_success', 'login_failure') and created_at >= date_trunc('day', now())),
    'success_today', (select count(*) from app.auth_events
        where event_type = 'login_success' and created_at >= date_trunc('day', now())),
    'failure_today', (select count(*) from app.auth_events
        where event_type = 'login_failure' and created_at >= date_trunc('day', now())),
    'locked_accounts', (select count(distinct lock_key) from app.auth_lockouts
        where scope = 'email' and locked_until > now() and lifted_at is null),
    'locked_ips', (select count(distinct lock_key) from app.auth_lockouts
        where scope = 'ip' and locked_until > now() and lifted_at is null),
    'suspicious_today', (select count(*) from app.auth_events
        where event_type = 'suspicious_activity' and created_at >= date_trunc('day', now())),
    'open_alerts', (select count(*) from app.security_alerts where status = 'open')
  ) into r;
  return r;
end $$;

create or replace function app.admin_list_auth_events(
  p_filter text default 'all', p_from timestamptz default null, p_to timestamptz default null,
  p_email text default null, p_ip text default null, p_limit int default 50, p_offset int default 0
) returns table (
  id bigint, event_ref uuid, created_at timestamptz, event_type text, result text, failure_reason text,
  method text, user_id text, email_display text, ip text, browser text, os text, device text, total_count bigint
)
language plpgsql stable security definer set search_path = pg_catalog, app, extensions, public as $$
declare
  v_hash bytea := app._email_hash(nullif(trim(p_email), ''));
  v_ip inet := app._safe_inet(nullif(trim(p_ip), ''));
begin
  perform app.require_admin();
  if nullif(trim(p_ip), '') is not null and v_ip is null then
    raise exception 'Adresse IP invalide';
  end if;
  return query
  select e.id, e.event_ref, e.created_at, e.event_type, e.result, e.failure_reason, e.method, e.user_id,
         coalesce(e.email, e.email_masked), host(e.ip), e.browser, e.os, e.device, count(*) over ()
  from app.auth_events e
  where (case coalesce(p_filter, 'all')
           when 'success' then e.event_type = 'login_success'
           when 'failure' then e.event_type = 'login_failure'
           when 'suspicious' then e.event_type in ('suspicious_activity', 'account_locked')
           when 'reset' then e.event_type in ('password_reset_request', 'password_reset_completed')
           else true end)
    and (p_from is null or e.created_at >= p_from)
    and (p_to is null or e.created_at < p_to)
    and (v_hash is null or e.email_hash = v_hash)
    and (v_ip is null or e.ip = v_ip)
  order by e.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end $$;

create or replace function app.admin_auth_event_detail(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, app as $$
declare
  e app.auth_events;
begin
  perform app.require_admin();
  select * into e from app.auth_events where id = p_id;
  if e.id is null then return null; end if;
  return jsonb_build_object(
    'id', e.id, 'event_ref', e.event_ref, 'created_at', e.created_at, 'event_type', e.event_type,
    'result', e.result, 'failure_reason', e.failure_reason, 'method', e.method, 'user_id', e.user_id,
    'email', coalesce(e.email, e.email_masked), 'email_known', e.email is not null,
    'ip', host(e.ip), 'user_agent', e.user_agent, 'browser', e.browser, 'os', e.os, 'device', e.device,
    'session_ref', e.session_ref, 'retention_class', e.retention_class, 'details', e.details,
    'same_ip_failures_24h', (select count(*) from app.auth_events x where e.ip is not null and x.ip = e.ip
        and x.event_type = 'login_failure' and x.created_at > e.created_at - interval '24 hours'
        and x.created_at <= e.created_at),
    'same_email_failures_24h', (select count(*) from app.auth_events x where e.email_hash is not null
        and x.email_hash = e.email_hash and x.event_type = 'login_failure'
        and x.created_at > e.created_at - interval '24 hours' and x.created_at <= e.created_at),
    'active_lock_email', (select max(locked_until) from app.auth_lockouts l where e.email_hash is not null
        and l.scope = 'email' and l.lock_key = encode(e.email_hash, 'hex') and l.locked_until > now() and l.lifted_at is null),
    'active_lock_ip', (select max(locked_until) from app.auth_lockouts l where e.ip is not null
        and l.scope = 'ip' and l.lock_key = host(e.ip) and l.locked_until > now() and l.lifted_at is null)
  );
end $$;

create or replace function app.admin_list_security_alerts(p_status text default 'open', p_limit int default 20)
returns table (id bigint, kind text, severity text, status text, first_seen timestamptz, last_seen timestamptz,
               occurrences int, details jsonb, acknowledged_at timestamptz)
language plpgsql stable security definer set search_path = pg_catalog, app as $$
begin
  perform app.require_admin();
  return query select a.id, a.kind, a.severity, a.status, a.first_seen, a.last_seen, a.occurrences, a.details, a.acknowledged_at
    from app.security_alerts a where p_status is null or a.status = p_status
    order by a.last_seen desc limit least(greatest(coalesce(p_limit, 20), 1), 100);
end $$;

create or replace function app.admin_ack_alert(p_id bigint) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app as $$
declare
  a app.users;
begin
  a := app.require_admin();
  update app.security_alerts set status = 'acknowledged', acknowledged_by = a.id, acknowledged_at = now()
   where id = p_id and status = 'open';
  if not found then return jsonb_build_object('ok', false, 'error', 'Alerte introuvable ou déjà traitée.'); end if;
  perform app.log_action(a.id, 'admin', 'security.alert_acknowledged', null, jsonb_build_object('alert_id', p_id));
  return jsonb_build_object('ok', true);
end $$;

create or replace function app.admin_list_lockouts() returns table (
  id bigint, scope text, label text, locked_until timestamptz, reason text, created_at timestamptz
)
language plpgsql stable security definer set search_path = pg_catalog, app as $$
begin
  perform app.require_admin();
  return query select l.id, l.scope, case when l.scope = 'ip' then l.lock_key else coalesce(l.email_masked, 'e-mail') end,
                      l.locked_until, l.reason, l.created_at
    from app.auth_lockouts l where l.locked_until > now() and l.lifted_at is null
    order by l.locked_until desc limit 100;
end $$;

create or replace function app.admin_lift_lockout(p_id bigint) returns jsonb
language plpgsql security definer set search_path = pg_catalog, app as $$
declare
  a app.users;
  l app.auth_lockouts;
begin
  a := app.require_admin();
  update app.auth_lockouts set lifted_at = now(), lifted_by = a.id
   where id = p_id and lifted_at is null and locked_until > now()
  returning * into l;
  if l.id is null then return jsonb_build_object('ok', false, 'error', 'Blocage introuvable ou déjà expiré.'); end if;
  perform app.log_action(a.id, 'admin', 'security.lock_lifted', null,
    jsonb_build_object('lock_id', l.id, 'scope', l.scope, 'label', case when l.scope = 'ip' then l.lock_key else l.email_masked end));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------------
revoke all on function
  app._setting_int(text, int), app._email_hash(text), app._account_exists(text),
  app._raise_alert(text, text, text, jsonb), app._active_lock(text, text)
from public, facturepro_app;

grant execute on function
  app.media_register(text, text, text, text, int, int, int, bigint),
  app.media_remove(text, uuid),
  app.media_mark_deleted(text),
  app.media_pending_deletions(int),
  app.media_current_logo(),
  app.my_media(text),
  app.declare_payment(text, int, text, text),
  app.admin_payment_proof_file(uuid),
  app.auth_check(text, text),
  app.auth_record(text, text, text, text, text, text, text, text, text, text, text, jsonb),
  app.auth_reset_request(text, text, text, text, text, text),
  app.ensure_user_session(text, text, text, text, text, text, text, text, text),
  app.purge_security_logs(),
  app.admin_security_overview(),
  app.admin_list_auth_events(text, timestamptz, timestamptz, text, text, int, int),
  app.admin_auth_event_detail(bigint),
  app.admin_list_security_alerts(text, int),
  app.admin_ack_alert(bigint),
  app.admin_list_lockouts(),
  app.admin_lift_lockout(bigint)
to facturepro_app;

-- =============================================================================
-- ÉTAPE 2 — RÔLE DE CONNEXION DU SERVEUR (à faire UNE fois, à la main)
-- Remplace le mot de passe par une valeur longue et aléatoire
-- (ex. : openssl rand -base64 32). Ne le mets jamais dans le code.
--
--   alter role facturepro_app with login password 'COLLE_ICI_UN_MOT_DE_PASSE_LONG';
--
-- Puis dans Vercel → Settings → Environment Variables :
--   DATABASE_URL = postgresql://facturepro_app:<mot_de_passe>@<hôte-pooler-neon>/neondb?sslmode=require
-- (copie l'hôte depuis Neon → Connect, en remplaçant l'utilisateur neondb_owner
--  par facturepro_app). N'utilise JAMAIS la connexion neondb_owner dans l'app.
--
-- =============================================================================
-- ÉTAPE 3 — PREMIER ADMINISTRATEUR (voir db/bootstrap_first_admin.sql)
--   1) Crée ton compte dans l'app (/inscription ou « Continuer avec Google »)
--      et connecte-toi une fois.
--   2) Exécute ici, avec neondb_owner :
--        select app.bootstrap_first_admin('ton.email@exemple.com');
--   3) Va sur /admin : l'app te demandera de scanner le QR code avec
--      Google Authenticator.
-- =============================================================================
