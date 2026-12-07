-- 0010 : progression du guide interactif (FACTURE PRO AI GUIDE)
-- Migration additive : aucune table ni colonne existante n'est modifiée.

create table if not exists fp.guide_progress (
  user_id text primary key references auth."user" (id) on delete cascade,
  started_at jsonb not null default '[]'::jsonb,
  completed_at jsonb not null default '[]'::jsonb,
  ignored_at jsonb not null default '[]'::jsonb,
  last_guide text,
  last_step integer not null default 0,
  updated_at timestamptz not null default now()
);
