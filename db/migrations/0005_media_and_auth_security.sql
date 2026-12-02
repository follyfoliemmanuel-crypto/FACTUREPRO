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
