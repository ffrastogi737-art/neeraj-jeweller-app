-- Marketing step 1 tests: brand profile, posts, owner approvals, scheduled posts, isolation.
-- Run with: psql -v ON_ERROR_STOP=1 -f supabase/tests/content.test.sql
-- Plain SQL assertions. Everything is rolled back.
\set QUIET on
begin;

-- ---------- helpers ----------
create function pg_temp.expect(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', label; end if;
  raise notice 'ok  %', label;
end $$;
create function pg_temp.expect_ok(stmt text, label text) returns void language plpgsql as $$
begin
  execute stmt;
  raise notice 'ok  %', label;
exception when others then
  raise exception 'FAIL: % — unexpected error % (%)', label, sqlstate, sqlerrm;
end $$;
-- Expect a specific SQLSTATE: 42501 permission/RLS, 23514 rule/check, 23503 wrong-business link, 23505 duplicate.
create function pg_temp.expect_code(stmt text, code text, label text) returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'FAIL: % — expected error %, but it succeeded', label, code;
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  if sqlstate <> code then
    raise exception 'FAIL: % — expected error %, got % (%)', label, code, sqlstate, sqlerrm;
  end if;
  raise notice 'ok  %', label;
end $$;
grant execute on function pg_temp.expect(boolean, text), pg_temp.expect_ok(text, text),
  pg_temp.expect_code(text, text, text) to anon, authenticated;

-- ---------- fixtures (as postgres) ----------
select id as nid from public.businesses where slug = 'neeraj' \gset
select id as rid from public.businesses where slug = 'radha-krishna' \gset
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'
\set O '00000000-0000-0000-0000-00000000000c'
\set P_N '20000000-0000-0000-0000-000000000011'
\set P_R '20000000-0000-0000-0000-000000000012'
\set C1 '40000000-0000-0000-0000-000000000001'

insert into auth.users (id, email) values
  (:'A', 'a@test.local'), (:'B', 'b@test.local'), (:'O', 'owner@test.local');
insert into public.user_business values
  (:'A', :'nid', 'staff'), (:'B', :'rid', 'staff'), (:'O', :'nid', 'owner'), (:'O', :'rid', 'owner');
insert into public.products (id, business_id, name, material) values
  (:'P_N', :'nid', 'Gold choker', 'gold'), (:'P_R', :'rid', 'Kundan jhumka', 'imitation');
insert into public.content_items (id, business_id, product_id, channel, caption)
  values (:'C1', :'nid', :'P_N', 'instagram', 'Gold choker');

select pg_temp.expect((select count(*) from public.brand_profiles
  where languages = array['en', 'hi', 'hinglish'] and festivals @> array['Diwali', 'Dhanteras']) = 2,
  'M1 both shops start with English, Hindi, Hinglish and Diwali, Dhanteras');

-- ======================= STAFF OF NEERAJ =======================
set local role authenticated;
set local request.jwt.claim.sub = :'A';

update public.brand_profiles set tone = 'staff edit' where business_id = :'nid';
select pg_temp.expect((select tone from public.brand_profiles where business_id = :'nid') = '',
  'M2 staff cannot change the brand profile (owner only)');
select pg_temp.expect_code(format($s$insert into public.brand_profiles (business_id) values (%L)$s$, :'nid'),
  '42501', 'M3 the app cannot create brand profiles');

select pg_temp.expect_ok(format($s$insert into public.content_items (business_id, product_id, channel, language, caption, hashtags)
  values (%L, %L, 'instagram', 'hinglish', 'Naya design', array['#gold'])$s$, :'nid', :'P_N'),
  'M4 staff drafts a post for a real product of their own shop');
select pg_temp.expect_code(format($s$insert into public.content_items (business_id, channel) values (%L, 'facebook')$s$, :'rid'),
  '42501', 'M5 staff cannot create a post for the other shop');
select pg_temp.expect_code(format($s$insert into public.content_items (business_id, product_id, channel) values (%L, %L, 'facebook')$s$, :'nid', :'P_R'),
  '23503', 'M6 a Neeraj post cannot use a Radha Krishna product');
select pg_temp.expect_code(format($s$insert into public.content_items (business_id, channel, caption) values (%L, 'instagram', %L)$s$, :'nid', repeat('x', 2201)),
  '23514', 'M7 caption longer than 2,200 characters is rejected');
select pg_temp.expect_code(format($s$insert into public.content_items (business_id, channel, hashtags)
  values (%L, 'instagram', (select array_agg('#t' || g) from generate_series(1, 31) g))$s$, :'nid'),
  '23514', 'M8 more than 30 hashtags is rejected');
select pg_temp.expect_code(format($s$insert into public.content_items (business_id, channel, format) values (%L, 'google_business', 'reel')$s$, :'nid'),
  '23514', 'M9 Google Business posts cannot be reels');
select pg_temp.expect_code(format($s$insert into public.content_items (business_id, channel, status) values (%L, 'instagram', 'approved')$s$, :'nid'),
  '42501', 'M10 the app cannot create an already-approved post');
select pg_temp.expect_code(format($s$insert into public.content_items (business_id, channel, source) values (%L, 'instagram', 'ai')$s$, :'nid'),
  '42501', 'M11 the app cannot mark a post as AI-made');

select pg_temp.expect_ok(format($s$update public.content_items set status = 'in_review' where id = %L$s$, :'C1'),
  'M12 staff sends a draft for review');
select pg_temp.expect_code(format($s$update public.content_items set status = 'approved' where id = %L$s$, :'C1'),
  '42501', 'M13 staff cannot approve a post by changing its status');
select pg_temp.expect_code(format($s$insert into public.approvals (business_id, content_id, content_version, decision)
  values (%L, %L, 1, 'approved')$s$, :'nid', :'C1'),
  '42501', 'M14 staff cannot record an approval (owner only)');

-- ======================= OWNER =======================
set local request.jwt.claim.sub = :'O';

select pg_temp.expect_code(format($s$insert into public.approvals (business_id, content_id, content_version, decision)
  values (%L, %L, 2, 'approved')$s$, :'nid', :'C1'),
  '23514', 'M16 an approval for a version the owner did not see is rejected');
select pg_temp.expect_code(format($s$insert into public.approvals (business_id, content_id, content_version, decision)
  values (%L, %L, 1, 'approved')$s$, :'rid', :'C1'),
  '23503', 'M17 an approval cannot point at the other shop''s post');
select pg_temp.expect_ok(format($s$insert into public.approvals (business_id, content_id, content_version, decision)
  values (%L, %L, 1, 'approved')$s$, :'nid', :'C1'),
  'M18 owner approves the post in review');
select pg_temp.expect((select status from public.content_items where id = :'C1') = 'approved',
  'M19 the approval moves the post to approved');
select pg_temp.expect((select decided_by from public.approvals where content_id = :'C1') = :'O'::uuid,
  'M20 the approval records who decided');

set local request.jwt.claim.sub = :'A';
select pg_temp.expect_code(format($s$insert into public.scheduled_posts (business_id, content_id, scheduled_for)
  values (%L, %L, now() + interval '1 day')$s$, :'nid', :'C1'),
  '42501', 'M15 staff cannot schedule even an approved post (owner only)');
set local request.jwt.claim.sub = :'O';

select pg_temp.expect_code(format($s$update public.content_items set caption = 'changed' where id = %L$s$, :'C1'),
  '23514', 'M21 an approved post cannot be edited');
select pg_temp.expect_code(format($s$update public.approvals set note = 'x' where content_id = %L$s$, :'C1'),
  '42501', 'M22 approvals cannot be changed by the app');
select pg_temp.expect_code(format($s$delete from public.approvals where content_id = %L$s$, :'C1'),
  '42501', 'M23 approvals cannot be deleted by the app');

select id as c4 from public.content_items where caption = 'Naya design' \gset
select pg_temp.expect_code(format($s$insert into public.scheduled_posts (business_id, content_id, scheduled_for)
  values (%L, %L, now() + interval '1 day')$s$, :'nid', :'c4'),
  '23514', 'M24 a draft cannot be scheduled');
select pg_temp.expect_code(format($s$insert into public.scheduled_posts (business_id, content_id, scheduled_for)
  values (%L, %L, now() - interval '1 hour')$s$, :'nid', :'C1'),
  '23514', 'M25 a post cannot be scheduled in the past');
select pg_temp.expect_ok(format($s$insert into public.scheduled_posts (business_id, content_id, scheduled_for)
  values (%L, %L, now() + interval '1 day')$s$, :'nid', :'C1'),
  'M26 owner schedules the approved post');
select pg_temp.expect_code(format($s$insert into public.scheduled_posts (business_id, content_id, scheduled_for)
  values (%L, %L, now() + interval '2 days')$s$, :'nid', :'C1'),
  '23505', 'M27 the same post cannot be scheduled twice');
select pg_temp.expect_code(format($s$update public.scheduled_posts set status = 'published' where content_id = %L$s$, :'C1'),
  '42501', 'M28 the app cannot mark a post as published');
select pg_temp.expect_code(format($s$update public.scheduled_posts set platform_post_id = '123' where content_id = %L$s$, :'C1'),
  '42501', 'M29 the app cannot write publishing results');
select pg_temp.expect_ok(format($s$update public.scheduled_posts set scheduled_for = now() + interval '3 days' where content_id = %L$s$, :'C1'),
  'M30 owner can move a pending post to another time');

select pg_temp.expect_ok(format($s$insert into public.approvals (business_id, content_id, content_version, decision, note)
  values (%L, %L, 1, 'changes_requested', 'Use the Hindi caption')$s$, :'nid', :'C1'),
  'M31 owner requests changes on an approved post');
select pg_temp.expect((select status from public.content_items where id = :'C1') = 'draft',
  'M32 requesting changes returns the post to draft');
select pg_temp.expect((select status from public.scheduled_posts where content_id = :'C1') = 'cancelled',
  'M33 requesting changes cancels its pending schedule');

select pg_temp.expect_ok(format($s$update public.content_items set status = 'in_review' where id = %L$s$, :'C1'),
  'M34 post goes back to review unchanged');
select pg_temp.expect_code(format($s$update public.content_items set status = 'approved' where id = %L$s$, :'C1'),
  '42501', 'M35 an older approval cannot be reused after changes were requested');
select pg_temp.expect_ok(format($s$update public.content_items set caption = 'Sone ka choker', language = 'hi' where id = %L$s$, :'C1'),
  'M36 the post can be edited while in review');
select pg_temp.expect((select version from public.content_items where id = :'C1') = 2,
  'M37 every edit creates a new version');
select pg_temp.expect_ok(format($s$insert into public.approvals (business_id, content_id, content_version, decision)
  values (%L, %L, 2, 'approved')$s$, :'nid', :'C1'),
  'M38 owner approves the new version');
select pg_temp.expect_ok(format($s$insert into public.scheduled_posts (business_id, content_id, scheduled_for)
  values (%L, %L, now() + interval '1 day')$s$, :'nid', :'C1'),
  'M39 the re-approved post can be scheduled again');

select pg_temp.expect_code(format($s$delete from public.products where id = %L$s$, :'P_N'),
  '23503', 'M40 a product used in a post cannot be deleted (archive it instead)');

update public.brand_profiles set festivals = array['Diwali', 'Dhanteras', 'Akshaya Tritiya'] where business_id = :'nid';
select pg_temp.expect((select cardinality(festivals) from public.brand_profiles where business_id = :'nid') = 3,
  'M41 owner can edit the brand profile');
select pg_temp.expect_code(format($s$update public.brand_profiles set languages = array['fr'] where business_id = %L$s$, :'nid'),
  '23514', 'M42 only English, Hindi and Hinglish are allowed');

-- ======================= STAFF OF RADHA KRISHNA =======================
set local request.jwt.claim.sub = :'B';

select pg_temp.expect((select count(*) from public.content_items where business_id = :'nid') = 0,
  'M43 the other shop''s staff cannot see Neeraj posts');
select pg_temp.expect((select count(*) from public.approvals) = 0 and (select count(*) from public.scheduled_posts) = 0,
  'M44 the other shop''s staff cannot see Neeraj approvals or schedules');
select pg_temp.expect((select count(*) from public.brand_profiles) = 1,
  'M45 staff see only their own shop''s brand profile');
update public.content_items set caption = 'hijack' where id = :'C1';

-- ======================= LOGGED OUT =======================
set local role anon;
select pg_temp.expect_code($s$select count(*) from public.content_items$s$, '42501', 'M46 logged-out users cannot read posts');

-- ======================= BACKEND PUBLISHER (postgres / service role) =======================
reset role;
select pg_temp.expect((select caption from public.content_items where id = :'C1') = 'Sone ka choker',
  'M47 the other shop''s staff could not change a Neeraj post');
select pg_temp.expect_code(format($s$update public.scheduled_posts set status = 'published' where content_id = %L and status = 'pending'$s$, :'C1'),
  '23514', 'M48 published needs a platform post id and time');
select pg_temp.expect_ok(format($s$update public.scheduled_posts set status = 'published', platform_post_id = '17890001', published_at = now()
  where content_id = %L and status = 'pending'$s$, :'C1'),
  'M49 the publisher records a published post');
select pg_temp.expect_code(format($s$update public.approvals set note = 'x' where content_id = %L$s$, :'C1'),
  '42501', 'M50 approvals stay permanent even for the backend');

\echo ALL CONTENT TESTS PASSED
rollback;
