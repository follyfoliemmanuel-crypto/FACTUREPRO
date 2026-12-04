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
