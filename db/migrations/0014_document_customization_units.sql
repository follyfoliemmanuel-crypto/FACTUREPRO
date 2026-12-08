-- 0014: document customization + custom units (additive)
alter table fp.profiles
  add column if not exists document_settings jsonb;

alter table fp.documents
  add column if not exists render_settings jsonb;

create table if not exists fp.custom_units (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references auth."user"(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  constraint custom_units_name_check check (char_length(trim(name)) between 1 and 40),
  constraint custom_units_user_name_key unique (user_id, name)
);
create index if not exists custom_units_user_idx on fp.custom_units (user_id, name);