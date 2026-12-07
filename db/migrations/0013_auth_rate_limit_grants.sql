-- 0013: grants for repaired Better Auth rate limiting table (additive, idempotent)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'facturepro_app') then
    grant usage on schema auth to facturepro_app;
    grant select, insert, update, delete on auth.rate_limit to facturepro_app;
  end if;
end $$;