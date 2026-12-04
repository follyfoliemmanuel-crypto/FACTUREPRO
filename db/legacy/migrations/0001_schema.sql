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
