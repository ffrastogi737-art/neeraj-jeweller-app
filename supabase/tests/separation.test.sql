-- Business separation + keep-alive security tests.
-- Run with: psql -v ON_ERROR_STOP=1 -f supabase/tests/separation.test.sql
-- Plain SQL assertions (no pgTAP needed). Everything is rolled back.
\set QUIET on
begin;

-- Fixtures: A = Neeraj only, B = Radha Krishna only, O = owner of both, N = no links.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'owner@test.local'),
  ('00000000-0000-0000-0000-00000000000d', 'none@test.local');
insert into public.user_business (user_id, business_id, role)
select '00000000-0000-0000-0000-00000000000a'::uuid, id, 'staff' from public.businesses where slug = 'neeraj'
union all
select '00000000-0000-0000-0000-00000000000b'::uuid, id, 'staff' from public.businesses where slug = 'radha-krishna'
union all
select '00000000-0000-0000-0000-00000000000c'::uuid, id, 'owner' from public.businesses;

create temp table snapshot as
  select md5(string_agg(t::text, ',' order by t::text)) as h
  from (select b::text as t from public.businesses b
        union all select ub::text from public.user_business ub) x;
grant select on snapshot to anon, authenticated;

-- Helper: expect the given statement to fail with insufficient_privilege (42501).
create function pg_temp.expect_denied(stmt text, label text) returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'FAIL: % — expected permission denied', label;
exception when insufficient_privilege then
  raise notice 'ok  %', label;
end $$;
grant execute on function pg_temp.expect_denied(text, text) to anon, authenticated;

create function pg_temp.expect(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', label; end if;
  raise notice 'ok  %', label;
end $$;
grant execute on function pg_temp.expect(boolean, text) to anon, authenticated;

-- ---------- User A (Neeraj only) ----------
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select pg_temp.expect((select count(*) from public.businesses) = 1, 'A sees exactly 1 business');
select pg_temp.expect((select slug from public.businesses) = 'neeraj', 'A sees Neeraj, not Radha Krishna');
select pg_temp.expect((select count(*) from public.user_business) = 1, 'A sees only own membership');
select pg_temp.expect_denied($$insert into public.businesses (slug, name, type) values ('x','x','artificial')$$, 'A cannot insert business');
select pg_temp.expect_denied($$update public.businesses set name = 'x'$$, 'A cannot update business');
select pg_temp.expect_denied($$delete from public.businesses$$, 'A cannot delete business');
select pg_temp.expect_denied($$insert into public.user_business values ('00000000-0000-0000-0000-00000000000a', (select id from public.businesses limit 1), 'owner')$$, 'A cannot add membership');
select pg_temp.expect_denied($$delete from public.user_business$$, 'A cannot delete membership');

-- ---------- User B (Radha Krishna only) ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select pg_temp.expect((select string_agg(slug, ',') from public.businesses) = 'radha-krishna', 'B sees only Radha Krishna');

-- ---------- Owner (both) ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select pg_temp.expect((select count(*) from public.businesses) = 2, 'Owner sees both businesses (Combined view)');

-- ---------- User with no links ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
select pg_temp.expect((select count(*) from public.businesses) = 0, 'Unlinked user sees 0 businesses');

-- ---------- Logged out (anon) ----------
reset role;
set local role anon;
set local request.jwt.claim.sub = '';
select pg_temp.expect_denied($$select * from public.businesses$$, 'Logged-out cannot read businesses');
select pg_temp.expect_denied($$select * from public.user_business$$, 'Logged-out cannot read memberships');
select pg_temp.expect_denied($$select * from public.heartbeat$$, 'anon cannot read heartbeat');
select pg_temp.expect_denied($$update public.heartbeat set at = now()$$, 'anon cannot update heartbeat directly');
reset role;

-- ---------- keepalive() ----------
update public.heartbeat set at = '2000-01-01' where id = 1;
set local role anon;
select public.keepalive();
reset role;
select pg_temp.expect((select at > '2000-01-01' from public.heartbeat), 'anon can call keepalive() and it updates heartbeat');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select pg_temp.expect_denied($$select public.keepalive()$$, 'authenticated cannot call keepalive()');
select pg_temp.expect_denied($$select * from public.heartbeat$$, 'authenticated cannot read heartbeat');
reset role;

select pg_temp.expect(
  (select pronargs = 0 from pg_proc where oid = 'public.keepalive()'::regprocedure),
  'keepalive() takes zero arguments');
select pg_temp.expect(
  (select prosecdef and proconfig = array['search_path=""'] from pg_proc where oid = 'public.keepalive()'::regprocedure),
  'keepalive() is security definer with empty search_path');
select pg_temp.expect(
  not has_function_privilege('public', 'public.keepalive()', 'execute'),
  'PUBLIC cannot execute keepalive()');
select pg_temp.expect(
  (select h from snapshot) = (select md5(string_agg(t::text, ',' order by t::text))
     from (select b::text as t from public.businesses b
           union all select ub::text from public.user_business ub) x),
  'Business tables unchanged after keepalive()');

\echo ALL TESTS PASSED
rollback;
