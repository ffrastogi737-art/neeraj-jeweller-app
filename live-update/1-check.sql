-- STEP 1 of 3: read-only check. Changes nothing. Every row must say OK.
with c(name, result, expected) as (
  select 'Postgres 15 or newer (needed for the security_invoker view)', (current_setting('server_version_num')::int >= 150000)::text, 'true'
  union all select 'Phase 1: businesses rows', (select count(*) from public.businesses)::text, '2'
  union all select 'Phase 1: owner links (you, both businesses)', (select count(*) from public.user_business where role = 'owner')::text, '2'
  union all select 'Phase 1: heartbeat table exists', (to_regclass('public.heartbeat') is not null)::text, 'true'
  union all select 'Phase 1: keepalive() exists', (to_regprocedure('public.keepalive()') is not null)::text, 'true'
  union all select 'categories not there yet', (to_regclass('public.categories') is null)::text, 'true'
  union all select 'products not there yet', (to_regclass('public.products') is null)::text, 'true'
  union all select 'product_images not there yet', (to_regclass('public.product_images') is null)::text, 'true'
  union all select 'product_memory not there yet', (to_regclass('public.product_memory') is null)::text, 'true'
  union all select 'no clashing functions', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('is_member', 'touch_updated_at', 'categories_validate', 'products_validate'))::text, '0'
  union all select 'no product-images bucket yet', (select count(*) from storage.buckets where id = 'product-images')::text, '0'
  union all select 'no clashing storage policies', (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'product_images_files_%')::text, '0'
  union all select 'storage.buckets has the size and type columns', (select count(*) from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name in ('file_size_limit', 'allowed_mime_types'))::text, '2'
  union all select 'you may create policies on storage.objects', pg_has_role(current_user, (select relowner from pg_class where oid = 'storage.objects'::regclass), 'usage')::text, 'true'
)
select name, result, expected, case when result = expected then 'OK' else 'STOP' end as status
from c order by status desc, name;
