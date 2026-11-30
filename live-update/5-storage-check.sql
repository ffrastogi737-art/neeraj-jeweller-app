-- STEP 5 (after the Dashboard bucket and 3 policies): read-only. Every row must say OK.
with c(name, result, expected) as (
  select 'bucket product-images exists', (select count(*) from storage.buckets where id = 'product-images')::text, '1'
  union all select 'bucket is private', (select (not public)::text from storage.buckets where id = 'product-images'), 'true'
  union all select 'bucket size limit (bytes)', (select file_size_limit::text from storage.buckets where id = 'product-images'), '3145728'
  union all select 'bucket file type', (select allowed_mime_types::text from storage.buckets where id = 'product-images'), '{image/webp}'
  union all select 'photo policies: operations', (select coalesce(string_agg(cmd, ',' order by cmd), 'none') from pg_policies where schemaname = 'storage' and tablename = 'objects' and coalesce(qual, '') || coalesce(with_check, '') like '%product-images%'), 'DELETE,INSERT,SELECT'
  union all select 'photo policies: signed-in users only', (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and coalesce(qual, '') || coalesce(with_check, '') like '%product-images%' and roles <> '{authenticated}')::text, '0'
)
select name, result, expected, case when result = expected then 'OK' else 'STOP' end as status
from c order by status desc, name;
