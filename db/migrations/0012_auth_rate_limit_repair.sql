-- 0012: repair Better Auth rate limiting table (additive, idempotent)
create schema if not exists auth;

create table if not exists auth.rate_limit (
  id           text primary key,
  key          text not null,
  count        integer not null,
  last_request bigint not null
);
create unique index if not exists rate_limit_key_key on auth.rate_limit (key);