-- Use ONLY if step 3 shows STOP. Removes everything step 2 added (the new tables are still empty); Phase 1 data stays.
-- Afterwards, delete the empty "product-images" bucket in Supabase Storage before trying step 2 again.
begin;
drop table if exists public.scheduled_posts, public.approvals, public.content_items, public.brand_profiles;
drop function if exists public.content_items_guard(), public.approvals_validate(), public.approvals_apply(), public.scheduled_posts_guard();
drop policy if exists product_images_files_read on storage.objects;
drop policy if exists product_images_files_upload on storage.objects;
drop policy if exists product_images_files_remove on storage.objects;
drop view if exists public.product_memory;
drop table if exists public.product_images, public.products, public.categories;
drop function if exists public.products_validate();
drop function if exists public.categories_validate();
drop function if exists public.touch_updated_at();
drop function if exists public.is_member(uuid, boolean);
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated;
commit;
