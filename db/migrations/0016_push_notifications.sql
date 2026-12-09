-- 0016 : préférences de notifications et abonnements Web Push.
-- Aucune donnée existante n'est modifiée ; tables additives uniquement.
create table if not exists fp.notification_preferences (
  user_id text primary key references auth."user"(id) on delete cascade,
  in_app boolean not null default true,
  push boolean not null default true,
  payments boolean not null default true,
  activations boolean not null default true,
  subscription boolean not null default true,
  security boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists fp.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references auth."user"(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  failure_count integer not null default 0,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint push_subscriptions_endpoint_key unique (endpoint)
);

create index if not exists push_subscriptions_user_idx on fp.push_subscriptions (user_id);
