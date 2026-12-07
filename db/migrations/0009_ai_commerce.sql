-- 0009 : assistant IA, dépenses, règlements de factures, configuration.
-- Migration strictement additive : aucune table ni colonne existante n'est modifiée.

-- --- Dépenses de l'entreprise ------------------------------------------------
create table if not exists fp.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references auth."user" (id) on delete cascade,
  label text not null,
  category text not null default 'autre',
  amount integer not null,
  spent_at date not null default current_date,
  note text not null default '',
  receipt_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expenses_label_check check (char_length(label) between 1 and 160),
  constraint expenses_amount_check check (amount > 0),
  constraint expenses_category_check check (
    category in ('achat','transport','salaire','loyer','energie','communication','impots','autre')
  )
);
create index if not exists expenses_user_date_idx on fp.expenses (user_id, spent_at desc);

-- --- Règlements (paiements partiels et multiples) des factures ---------------
create table if not exists fp.document_payments (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references auth."user" (id) on delete cascade,
  document_id uuid not null references fp.documents (id) on delete cascade,
  amount integer not null,
  method text not null default 'espece',
  paid_at date not null default current_date,
  reference text not null default '',
  note text not null default '',
  proof_key text,
  created_at timestamptz not null default now(),
  constraint document_payments_amount_check check (amount > 0),
  constraint document_payments_method_check check (
    method in ('espece','flooz','tmoney','virement','cheque','autre')
  )
);
create index if not exists document_payments_doc_idx on fp.document_payments (document_id, paid_at desc);
create index if not exists document_payments_user_idx on fp.document_payments (user_id, paid_at desc);

-- --- Assistant IA : conversations et messages --------------------------------
create table if not exists fp.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references auth."user" (id) on delete cascade,
  scope text not null default 'business',
  title text not null default 'Nouvelle conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_conversations_scope_check check (scope in ('business','admin'))
);
create index if not exists ai_conversations_user_idx on fp.ai_conversations (user_id, scope, updated_at desc);

create table if not exists fp.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references fp.ai_conversations (id) on delete cascade,
  role text not null,
  content text not null,
  model text,
  created_at timestamptz not null default now(),
  constraint ai_messages_role_check check (role in ('user','assistant'))
);
create index if not exists ai_messages_conversation_idx on fp.ai_messages (conversation_id, created_at);

-- --- Assistant IA : consommation, erreurs et quotas --------------------------
create table if not exists fp.ai_usage (
  id bigserial primary key,
  user_id text,
  scope text not null default 'business',
  model text not null default '',
  ok boolean not null default true,
  fallback_used boolean not null default false,
  prompt_tokens integer not null default 0,
  completion_tokens integer not null default 0,
  latency_ms integer not null default 0,
  error_code text,
  created_at timestamptz not null default now(),
  constraint ai_usage_scope_check check (scope in ('business','admin','document'))
);
create index if not exists ai_usage_user_time_idx on fp.ai_usage (user_id, created_at desc);
create index if not exists ai_usage_time_idx on fp.ai_usage (created_at desc);

-- --- Réglages applicatifs (modèles IA, quotas, activation) ------------------
create table if not exists fp.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
