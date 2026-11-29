-- Schema-wide guard (audit F-4): fails if any future table/view/function is left open.
-- Run with: psql -v ON_ERROR_STOP=1 -f supabase/tests/rls_guard.test.sql
\set QUIET on
begin;

create function pg_temp.expect_none(q text, label text) returns void language plpgsql as $$
declare bad text;
begin
  execute 'select string_agg(x::text, '', '') from (' || q || ') s(x)' into bad;
  if bad is not null then raise exception 'FAIL: % — %', label, bad; end if;
  raise notice 'ok  %', label;
end $$;

select pg_temp.expect_none($q$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity$q$,
  'every public table has row-level security enabled');

select pg_temp.expect_none($q$
  select c.relname || ':' || p.privilege_type
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  cross join lateral (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(privilege_type)
  where n.nspname = 'public' and c.relkind in ('r', 'v', 'm')
    and has_table_privilege('anon', c.oid, p.privilege_type)$q$,
  'logged-out (anon) has no privilege on any public table or view');

select pg_temp.expect_none($q$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'v'
    and not coalesce('security_invoker=true' = any(c.reloptions), false)$q$,
  'every public view runs as the caller (security_invoker)');

select pg_temp.expect_none($q$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.proname not in ('keepalive', 'is_member')$q$,
  'only approved SECURITY DEFINER functions exist (keepalive, is_member)');

select pg_temp.expect_none($q$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
    and not coalesce('search_path=""' = any(p.proconfig), false)$q$,
  'every SECURITY DEFINER function pins an empty search_path');

select pg_temp.expect_none($q$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
    and p.proname <> 'keepalive'$q$,
  'logged-out (anon) can run no public function except keepalive');

\echo ALL RLS GUARD TESTS PASSED
rollback;
