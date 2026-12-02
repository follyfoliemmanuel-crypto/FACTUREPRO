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
