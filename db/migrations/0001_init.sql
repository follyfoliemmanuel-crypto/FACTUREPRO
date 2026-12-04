-- =============================================================================
-- FACTURE PRO v1 — schéma complet (appliqué automatiquement au build Vercel)
--
--  auth : tables de Better Auth (comptes, sessions, 2FA, limitation de débit)
--  fp   : données de l'application
-- Ajout uniquement, idempotent : aucune table existante n'est modifiée ni
-- supprimée (les anciens schémas `app`/`public` éventuels restent intacts).
-- Doit rester identique à src/db/auth-schema.ts et src/db/app-schema.ts
-- (vérifié par tests/db.integration.test.ts).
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

revoke all on schema auth from public;

create schema if not exists fp;
comment on schema fp is 'FACTURE PRO : données de l''application';
revoke all on schema fp from public;

create table if not exists fp.profiles (
  user_id              text primary key references auth."user" (id) on delete cascade,
  role                 text not null default 'user' constraint profiles_role_check check (role in ('user','admin')),
  status               text not null default 'active' constraint profiles_status_check check (status in ('active','disabled')),
  subscription_ends_at timestamptz,
  company_name         text not null default '',
  phone                text not null default '',
  neighborhood         text not null default '',
  city                 text not null default 'Lomé',
  flooz_number         text not null default '',
  tmoney_number        text not null default '',
  slogan               text not null default '',
  logo_public_id       text,
  logo_version         integer,
  brand                jsonb,
  next_devis_number    integer not null default 1,
  next_facture_number  integer not null default 1,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table if not exists fp.clients (
  id           uuid primary key default gen_random_uuid(),
  user_id      text not null references auth."user" (id) on delete cascade,
  name         text not null,
  phone        text not null default '',
  neighborhood text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists clients_user_idx on fp.clients (user_id, name);

create table if not exists fp.documents (
  id         uuid primary key default gen_random_uuid(),
  user_id    text not null references auth."user" (id) on delete cascade,
  type       text not null constraint documents_type_check check (type in ('devis','facture')),
  numero     text not null,
  status     text not null default 'brouillon',
  client_id  uuid references fp.clients (id) on delete set null,
  client     jsonb not null,
  issue_date date not null,
  items      jsonb not null,
  discount   integer not null default 0,
  total      bigint not null default 0,
  notes      text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documents_amounts_check check (total >= 0 and discount >= 0)
);
create unique index if not exists documents_numero_key on fp.documents (user_id, type, numero);
create index if not exists documents_user_idx on fp.documents (user_id, created_at);

create table if not exists fp.payments (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references auth."user" (id) on delete cascade,
  method      text not null,
  payer_phone text not null,
  reference   text not null,
  amount      integer not null,
  status      text not null default 'pending' constraint payments_status_check check (status in ('pending','approved','rejected')),
  reviewed_by text,
  reviewed_at timestamptz,
  review_note text,
  created_at  timestamptz not null default now()
);
create unique index if not exists payments_reference_key on fp.payments (method, reference);
create index if not exists payments_status_idx on fp.payments (status, created_at);

create table if not exists fp.activation_codes (
  id         uuid primary key default gen_random_uuid(),
  code_hash  text not null,
  hint       text not null,
  status     text not null default 'active' constraint activation_codes_status_check check (status in ('active','used','revoked')),
  created_by text not null,
  used_by    text,
  used_at    timestamptz,
  note       text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists activation_codes_hash_key on fp.activation_codes (code_hash);

create table if not exists fp.audit_log (
  id         bigserial primary key,
  actor_id   text,
  action     text not null,
  target_id  text,
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_log_created_idx on fp.audit_log (created_at);
create index if not exists audit_log_action_idx on fp.audit_log (action, actor_id, created_at);
