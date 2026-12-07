-- 0011 : notifications in-app + extensions codes d'activation
-- Migration additive.

-- Extensions activation_codes
alter table fp.activation_codes
  add column if not exists assigned_to_user_id text references auth."user"(id) on delete set null,
  add column if not exists expires_at timestamptz,
  add column if not exists last_sent_at timestamptz,
  add column if not exists last_sent_channel text;

create index if not exists activation_codes_assigned_idx on fp.activation_codes (assigned_to_user_id, status, created_at desc);

-- Historique envois codes
create table if not exists fp.activation_code_sends (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null references fp.activation_codes(id) on delete cascade,
  admin_id text not null references auth."user"(id) on delete cascade,
  channel text not null,
  status text not null,
  error_message text not null default '',
  recipient text not null default '',
  created_at timestamptz not null default now(),
  constraint activation_code_sends_channel_check check (channel in ('email','whatsapp','manual')),
  constraint activation_code_sends_status_check check (status in ('sent','failed'))
);
create index if not exists activation_code_sends_code_idx on fp.activation_code_sends (code_id, created_at desc);

-- Notifications génériques
create table if not exists fp.notifications (
  id uuid primary key default gen_random_uuid(),
  scope text not null,
  user_id text references auth."user"(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null default '',
  href text,
  metadata jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_scope_check check (scope in ('user','admin')),
  constraint notifications_user_check check (
    (scope = 'user' and user_id is not null) or (scope = 'admin' and user_id is null)
  )
);
create index if not exists notifications_user_idx on fp.notifications (user_id, read_at, created_at desc);
create index if not exists notifications_admin_idx on fp.notifications (scope, created_at desc) where scope = 'admin';

-- Lectures notifications admin (par admin)
create table if not exists fp.admin_notification_reads (
  notification_id uuid not null references fp.notifications(id) on delete cascade,
  admin_id text not null references auth."user"(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, admin_id)
);
create index if not exists admin_notification_reads_admin_idx on fp.admin_notification_reads (admin_id, read_at desc);
