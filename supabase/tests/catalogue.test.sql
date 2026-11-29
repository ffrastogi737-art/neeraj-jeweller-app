-- Phase 2 catalogue tests: business rules, product memory, isolation, storage policies.
-- Run with: psql -v ON_ERROR_STOP=1 -f supabase/tests/catalogue.test.sql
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
-- Expect a specific SQLSTATE: 42501 permission/RLS, 23514 rule/check, 23503 wrong-business link.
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
\set CAT_N '10000000-0000-0000-0000-000000000001'
\set SUB_N '10000000-0000-0000-0000-000000000002'
\set CAT_R '10000000-0000-0000-0000-000000000003'
\set P_N '20000000-0000-0000-0000-000000000001'
\set P_R '20000000-0000-0000-0000-000000000002'
\set P_DEL '20000000-0000-0000-0000-000000000003'
\set IMG '30000000-0000-0000-0000-000000000001'

insert into auth.users (id, email) values
  (:'A', 'a@test.local'), (:'B', 'b@test.local'), (:'O', 'owner@test.local');
insert into public.user_business values
  (:'A', :'nid', 'staff'), (:'B', :'rid', 'staff'), (:'O', :'nid', 'owner'), (:'O', :'rid', 'owner');
insert into public.categories (id, business_id, parent_id, name) values
  (:'CAT_N', :'nid', null, 'Necklaces'), (:'SUB_N', :'nid', :'CAT_N', 'Chokers'), (:'CAT_R', :'rid', null, 'Earrings');
insert into public.products (id, business_id, category_id, name, material) values
  (:'P_N', :'nid', :'CAT_N', 'Gold choker', 'gold'),
  (:'P_R', :'rid', :'CAT_R', 'Kundan jhumka', 'imitation'),
  (:'P_DEL', :'nid', null, 'To be deleted', 'silver');
insert into public.product_images (business_id, product_id, path, thumb_path) values
  (:'nid', :'P_N', :'nid' || '/' || :'P_N' || '/' || :'IMG' || '.webp', :'nid' || '/' || :'P_N' || '/' || :'IMG' || '-thumb.webp'),
  (:'nid', :'P_DEL', :'nid' || '/' || :'P_DEL' || '/' || :'IMG' || '.webp', :'nid' || '/' || :'P_DEL' || '/' || :'IMG' || '-thumb.webp');
insert into storage.objects (bucket_id, name) values
  ('product-images', :'nid' || '/' || :'P_N' || '/' || :'IMG' || '.webp'),
  ('product-images', :'rid' || '/' || :'P_R' || '/' || :'IMG' || '.webp');

-- ======================= BUSINESS RULES (as owner of both) =======================
set local role authenticated;
set local request.jwt.claim.sub = :'O';

select pg_temp.expect_ok(format($s$insert into public.products (business_id, name, material) values (%L, 'Plain gold ring', 'gold')$s$, :'nid'),
  'R1 Neeraj gold with name only (no purity/HUID/weight/description/attributes) saves');
select pg_temp.expect_ok(format($s$insert into public.products (business_id, name, material, purity, huid, weight_grams)
  values (%L, 'Silver payal', 'silver', '925', 'AB12C3', 12.5)$s$, :'nid'),
  'R2 Neeraj silver with purity 925, HUID and weight saves');
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material) values (%L, 'x', %L)$s$, :'nid', m),
  '23514', 'R3 Neeraj rejects material ' || m)
  from unnest(array['gold_plated', 'imitation', 'artificial', 'other_artificial']) m;
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material) values (%L, 'x', %L)$s$, :'rid', m),
  '23514', 'R4 Radha Krishna rejects real ' || m)
  from unnest(array['gold', 'silver']) m;
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material, purity) values (%L, 'x', 'imitation', '22K')$s$, :'rid'),
  '23514', 'R5 Radha Krishna rejects a purity');
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material, huid) values (%L, 'x', 'gold_plated', 'AB12C3')$s$, :'rid'),
  '23514', 'R5 Radha Krishna rejects a HUID');
select pg_temp.expect_ok(format($s$insert into public.products (business_id, name, material) values (%L, 'Pearl set', 'imitation')$s$, :'rid'),
  'R6 Radha Krishna imitation with name only saves');
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material, purity) values (%L, 'x', 'gold', '925')$s$, :'nid'),
  '23514', 'R7 gold with a silver purity is rejected');
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material, purity) values (%L, 'x', 'silver', '22K')$s$, :'nid'),
  '23514', 'R7 silver with a gold purity is rejected');
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material, huid) values (%L, 'x', 'gold', %L)$s$, :'nid', h),
  '23514', 'R8 malformed HUID rejected: ' || h)
  from unnest(array['ab12c3', 'ABC12', 'ABC1234']) h;
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material, weight_grams) values (%L, 'x', 'gold', %s)$s$, :'nid', w),
  '23514', 'R9 weight rejected: ' || w)
  from unnest(array['0', '-1', '10001']) w;
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material) values (%L, %L, 'gold')$s$, :'nid', n),
  '23514', 'R11 invalid name rejected (length ' || length(n) || ')')
  from unnest(array['   ', repeat('x', 121)]) n;

-- ======================= PRODUCT MEMORY =======================
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material, verified_fields)
  values (%L, 'x', 'gold', '{name,purity}')$s$, :'nid'), '23514', 'M12 verified "purity" while purity is empty is rejected');
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material, verified_fields)
  values (%L, 'x', 'gold', '{price}')$s$, :'nid'), '23514', 'M13 unknown verified field (price) is rejected');
select pg_temp.expect_code(format($s$update public.products set ai_suggestions = '{}' where id = %L$s$, :'P_N'),
  '42501', 'M14 app users cannot write ai_suggestions');

reset role;
select pg_temp.expect_code(format($s$update public.products set ai_suggestions = '{"purity": {"value": "22K"}}' where id = %L$s$, :'P_N'),
  '23514', 'M15 suggestion without confidence is rejected (even for the server)');
select pg_temp.expect_code(format($s$update public.products set ai_suggestions = '{"purity": {"value": "22K", "confidence": 1.5}}' where id = %L$s$, :'P_N'),
  '23514', 'M15 suggestion with confidence 1.5 is rejected');
select pg_temp.expect_ok(format($s$update public.products set verified_fields = '{name,material}',
  ai_suggestions = '{"purity": {"value": "22K", "confidence": 0.62, "source": "photo"}}' where id = %L$s$, :'P_N'),
  'M15 suggestion with confidence 0.62 is stored');

set local role authenticated;
set local request.jwt.claim.sub = :'O';
select pg_temp.expect(
  (select verified_facts = jsonb_build_object('name', 'Gold choker', 'material', 'gold') from public.product_memory where id = :'P_N'),
  'M16 verified_facts holds only confirmed fields (no suggested purity)');
select pg_temp.expect(
  (select suggestions -> 'purity' ->> 'confidence' = '0.62' and not verified_facts ? 'purity' from public.product_memory where id = :'P_N'),
  'M16 suggestion kept separate with its confidence');
select pg_temp.expect(
  (select missing_information = array['purity', 'huid', 'weight_grams', 'description'] and photo_count = 1
     from public.product_memory where id = :'P_N'),
  'M16 missing information for a bare gold item: purity, HUID, weight, description');
select pg_temp.expect(
  (select missing_information = array['attributes', 'description', 'photo'] from public.product_memory where id = :'P_R'),
  'M16 missing information for a bare imitation item: attributes, description, photo (no purity/HUID)');

-- ======================= ISOLATION (staff A = Neeraj only) =======================
set local request.jwt.claim.sub = :'A';
select pg_temp.expect((select bool_and(business_id = :'nid') and count(*) > 0 from public.products), 'S17 A sees only Neeraj products');
select pg_temp.expect((select bool_and(business_id = :'nid') from public.categories), 'S17 A sees only Neeraj categories');
select pg_temp.expect((select bool_and(business_id = :'nid') from public.product_images), 'S17 A sees only Neeraj photos');
select pg_temp.expect((select bool_and(business_id = :'nid') from public.product_memory), 'S17 A sees only Neeraj product memory');
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material) values (%L, 'x', 'imitation')$s$, :'rid'),
  '42501', 'S18 A cannot add a product to Radha Krishna');
select pg_temp.expect_code(format($s$insert into public.categories (business_id, name) values (%L, 'x')$s$, :'rid'),
  '42501', 'S18 A cannot add a category to Radha Krishna');
select pg_temp.expect_code(format($s$insert into public.products (business_id, name, material, created_by) values (%L, 'x', 'gold', %L)$s$, :'nid', :'B'),
  '42501', 'S21 created_by cannot be faked');
select pg_temp.expect_ok(format($s$delete from public.products where id = %L$s$, :'P_N'), 'S22 staff delete runs');
select pg_temp.expect((select count(*) = 1 from public.products where id = :'P_N'), 'S22 staff delete removed nothing');
select pg_temp.expect_ok(format($s$update public.products set status = 'archived' where id = %L$s$, :'P_N'), 'S24 staff can archive');
select pg_temp.expect_ok(format($s$update public.products set status = 'active' where id = %L$s$, :'P_N'), 'S24 staff can restore');
select pg_temp.expect((select status = 'active' from public.products where id = :'P_N'), 'S24 restore took effect');
select pg_temp.expect_ok(format($s$delete from public.categories where id = %L$s$, :'SUB_N'), 'S31 staff category delete runs');
select pg_temp.expect((select count(*) = 1 from public.categories where id = :'SUB_N'), 'S31 staff category delete removed nothing');

set local request.jwt.claim.sub = :'B';
select pg_temp.expect((select bool_and(business_id = :'rid') and count(*) > 0 from public.products), 'S17 B sees only Radha Krishna products');

-- ======================= CROSS-BUSINESS LINKS (owner of both) =======================
set local request.jwt.claim.sub = :'O';
select pg_temp.expect_code(format($s$update public.products set business_id = %L where id = %L$s$, :'rid', :'P_N'),
  '42501', 'S19 a product cannot be moved to the other business');
select pg_temp.expect_code(format($s$update public.products set category_id = %L where id = %L$s$, :'CAT_R', :'P_N'),
  '23503', 'S20 a Radha Krishna category cannot be used on a Neeraj product');
select pg_temp.expect_code(format($s$insert into public.product_images (business_id, product_id, path, thumb_path)
  values (%L, %L, %L, %L)$s$, :'nid', :'P_R', :'nid' || '/' || :'P_R' || '/' || :'IMG' || '.webp',
  :'nid' || '/' || :'P_R' || '/' || :'IMG' || '-thumb.webp'),
  '23503', 'S20 a photo cannot claim the other business''s product');
select pg_temp.expect_code(format($s$insert into public.product_images (business_id, product_id, path, thumb_path)
  values (%L, %L, 'elsewhere/photo.webp', 'elsewhere/photo-thumb.webp')$s$, :'nid', :'P_N'),
  '23514', 'S20 a photo path outside its business/product folder is rejected');
select pg_temp.expect_code(format($s$insert into public.categories (business_id, parent_id, name) values (%L, %L, 'Too deep')$s$, :'nid', :'SUB_N'),
  '23514', 'C29 a subcategory cannot have its own subcategory');
select pg_temp.expect_code(format($s$delete from public.categories where id = %L$s$, :'CAT_N'),
  '23503', 'C30 a category in use cannot be deleted');
select pg_temp.expect_ok(format($s$delete from public.products where id = %L$s$, :'P_DEL'), 'S23 owner can delete a product');
select pg_temp.expect((select count(*) = 0 from public.product_images where product_id = :'P_DEL'), 'S23 its photo records went with it');

-- ======================= LOGGED OUT =======================
reset role;
set local role anon;
set local request.jwt.claim.sub = '';
select pg_temp.expect_code(format('select * from public.%I', t), '42501', 'S25 logged-out cannot read ' || t)
  from unnest(array['categories', 'products', 'product_images', 'product_memory']) t;
select pg_temp.expect_code($s$select public.is_member('00000000-0000-0000-0000-000000000000')$s$, '42501', 'S25 logged-out cannot call is_member');
select pg_temp.expect((select count(*) = 0 from storage.objects where bucket_id = 'product-images'), 'S25 logged-out sees no photo files');

-- ======================= STORAGE (staff A) =======================
reset role;
set local role authenticated;
set local request.jwt.claim.sub = :'A';
select pg_temp.expect((select count(*) = 1 and bool_and(name like :'nid' || '/%') from storage.objects where bucket_id = 'product-images'),
  'S26 A sees only Neeraj photo files');
select pg_temp.expect_ok(format($s$insert into storage.objects (bucket_id, name) values ('product-images', %L)$s$,
  :'nid' || '/' || :'P_N' || '/' || gen_random_uuid() || '.webp'), 'S26 A can upload into a Neeraj product folder');
select pg_temp.expect_code(format($s$insert into storage.objects (bucket_id, name) values ('product-images', %L)$s$,
  :'rid' || '/' || :'P_R' || '/x.webp'), '42501', 'S26 A cannot upload into Radha Krishna''s folder');
select pg_temp.expect_code(format($s$insert into storage.objects (bucket_id, name) values ('product-images', %L)$s$,
  :'nid' || '/' || gen_random_uuid() || '/x.webp'), '42501', 'S26 A cannot upload for a product that does not exist');
select pg_temp.expect_code(format($s$insert into storage.objects (bucket_id, name) values ('product-images', %L)$s$,
  'loose.webp'), '42501', 'S26 A cannot upload outside a business folder');
select pg_temp.expect_ok($s$update storage.objects set name = name || '.x' where bucket_id = 'product-images'$s$, 'S27 overwrite attempt runs');
select pg_temp.expect((select count(*) = 0 from storage.objects where name like '%.x'), 'S27 no file was overwritten or renamed');
-- S28: real Supabase rejects ANY direct SQL delete on storage tables (statement-level trigger
-- storage.protect_delete, which only checks this setting). SET LOCAL lifts that guard for this
-- transaction only; it does not touch row-level security, so the delete policy still decides
-- which rows A may delete. Plain Postgres has no such guard and ignores the setting.
set local storage.allow_delete_query = 'true';
select pg_temp.expect_ok(format($s$delete from storage.objects where name like %L$s$, :'rid' || '/%'), 'S28 delete in the other business runs');
select pg_temp.expect_ok(format($s$delete from storage.objects where name like %L$s$, :'nid' || '/%'), 'S28 delete in A''s own business runs');
reset role;
select pg_temp.expect((select count(*) = 1 from storage.objects where name like :'rid' || '/%'), 'S28 Radha Krishna file untouched (RLS still applies)');
select pg_temp.expect((select count(*) = 0 from storage.objects where name like :'nid' || '/%'), 'S28 A''s own-business files were deleted');
reset storage.allow_delete_query;
select pg_temp.expect(coalesce(nullif(current_setting('storage.allow_delete_query', true), ''), 'false') <> 'true', 'S28 the delete flag is switched off again');

\echo ALL CATALOGUE TESTS PASSED
rollback;
