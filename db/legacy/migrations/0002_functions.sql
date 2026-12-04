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
