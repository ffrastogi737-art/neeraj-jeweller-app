-- Phase 2: product catalogue, private photo storage, persistent product memory.
-- Apply to the live project only after owner approval.

-- ---------------------------------------------------------------
-- Future tables/functions/sequences created by this role start closed (audit F-4).
-- Every object below grants exactly what it needs.
-- ---------------------------------------------------------------
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
-- PUBLIC's built-in EXECUTE on new functions cannot be removed per schema, so each function below revokes it explicitly.

-- ---------------------------------------------------------------
-- Membership check used by every policy. SECURITY DEFINER avoids RLS recursion;
-- it only answers "is the caller a member (owner) of business b?".
-- ---------------------------------------------------------------
create function public.is_member(b uuid, owner_only boolean default false)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select exists (
    select 1 from public.user_business ub
    where ub.user_id = auth.uid() and ub.business_id = b
      and (not owner_only or ub.role = 'owner'));
$$;
revoke execute on function public.is_member(uuid, boolean) from public, anon, authenticated;
grant execute on function public.is_member(uuid, boolean) to authenticated;

create function public.touch_updated_at()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;
-- Trigger functions run without the caller needing EXECUTE; nobody may call them directly.
revoke execute on function public.touch_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------
-- Categories (one level of subcategory)
-- ---------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  parent_id uuid,
  name text not null check (length(trim(name)) between 1 and 60),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (id, business_id),
  -- a parent must belong to the same business
  foreign key (parent_id, business_id) references public.categories (id, business_id) on delete restrict
);
create unique index categories_unique_name
  on public.categories (business_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(trim(name)));

create function public.categories_validate()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if new.parent_id is not null and exists (
      select 1 from public.categories c where c.id = new.parent_id and c.parent_id is not null) then
    raise exception 'A subcategory cannot have its own subcategory' using errcode = 'check_violation';
  end if;
  if new.parent_id = new.id then
    raise exception 'A category cannot be its own parent' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke execute on function public.categories_validate() from public, anon, authenticated;
create trigger categories_validate before insert or update on public.categories
  for each row execute function public.categories_validate();

-- ---------------------------------------------------------------
-- Products. Optional facts stay NULL/empty; nothing optional blocks saving.
-- There is deliberately no price column.
-- ---------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  category_id uuid,
  name text not null check (length(trim(name)) between 1 and 120),
  description text not null default '' check (length(description) <= 4000),
  material text not null
    check (material in ('gold', 'silver', 'gold_plated', 'imitation', 'artificial', 'other_artificial')),
  purity text,
  huid text,
  weight_grams numeric(9, 3) check (weight_grams > 0 and weight_grams <= 10000),
  attributes jsonb not null default '{}' check (jsonb_typeof(attributes) = 'object'),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  status text not null default 'active' check (status in ('draft', 'active', 'archived')),
  -- Persistent product memory: user-confirmed field names vs. AI suggestions (never facts).
  verified_fields text[] not null default '{}',
  ai_suggestions jsonb not null default '{}' check (jsonb_typeof(ai_suggestions) = 'object'),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (category_id, business_id) references public.categories (id, business_id) on delete restrict,
  check (purity is null
      or (material = 'gold' and purity in ('14K', '18K', '20K', '22K', '23K', '24K'))
      or (material = 'silver' and purity in ('999', '990', '970', '925', '900', '800'))),
  check (huid is null or (material in ('gold', 'silver') and huid ~ '^[A-Z0-9]{6}$'))
);
create index products_business_updated on public.products (business_id, updated_at desc);

-- Business rules that depend on the business type, and memory integrity.
create function public.products_validate()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
declare
  btype text;
  f text;
  s record;
begin
  select b.type into btype from public.businesses b where b.id = new.business_id;
  if btype is null then
    raise exception 'Not a member of this business' using errcode = 'insufficient_privilege';
  end if;
  if btype = 'gold_silver' and new.material not in ('gold', 'silver') then
    raise exception 'Neeraj Jewellers lists real gold and silver only' using errcode = 'check_violation';
  end if;
  if btype = 'artificial' and new.material in ('gold', 'silver') then
    raise exception 'Real gold or silver cannot be listed under artificial jewellery' using errcode = 'check_violation';
  end if;
  if btype = 'artificial' and (new.purity is not null or new.huid is not null) then
    raise exception 'Artificial jewellery cannot carry purity or HUID' using errcode = 'check_violation';
  end if;
  -- A verified field must be a known fact field and must actually hold a value.
  foreach f in array new.verified_fields loop
    if f not in ('name', 'category_id', 'material', 'purity', 'huid', 'weight_grams', 'description', 'attributes', 'tags')
       or coalesce(to_jsonb(new) -> f, 'null'::jsonb) in ('null'::jsonb, '""'::jsonb, '{}'::jsonb, '[]'::jsonb) then
      raise exception 'Verified field "%" is unknown or empty', f using errcode = 'check_violation';
    end if;
  end loop;
  -- Every AI suggestion carries a confidence between 0 and 1 (it is never a fact).
  for s in select key, value from jsonb_each(new.ai_suggestions) loop
    if jsonb_typeof(s.value) <> 'object' or jsonb_typeof(s.value -> 'confidence') is distinct from 'number'
       or (s.value ->> 'confidence')::numeric not between 0 and 1 then
      raise exception 'AI suggestion "%" needs a confidence between 0 and 1', s.key using errcode = 'check_violation';
    end if;
  end loop;
  return new;
end $$;
revoke execute on function public.products_validate() from public, anon, authenticated;
create trigger products_validate before insert or update on public.products
  for each row execute function public.products_validate();
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------
-- Product photos (files live in the private storage bucket below)
-- ---------------------------------------------------------------
create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  product_id uuid not null,
  path text not null unique,
  thumb_path text not null unique,
  width int check (width > 0 and width <= 2048),
  height int check (height > 0 and height <= 2048),
  bytes int check (bytes > 0),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  foreign key (product_id, business_id) references public.products (id, business_id) on delete cascade,
  check (path ~ ('^' || business_id::text || '/' || product_id::text || '/[0-9a-f-]{36}\.webp$')),
  check (thumb_path ~ ('^' || business_id::text || '/' || product_id::text || '/[0-9a-f-]{36}-thumb\.webp$'))
);
create index product_images_product on public.product_images (product_id, sort_order);

-- ---------------------------------------------------------------
-- Row-level security and least-privilege grants
-- ---------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;

revoke all on table public.categories, public.products, public.product_images from public, anon, authenticated;
grant select, delete on table public.categories, public.products, public.product_images to authenticated;
-- Column-level insert/update: business_id, created_by, created_at and ai_suggestions are not writable from the app.
grant insert (business_id, parent_id, name, sort_order) on public.categories to authenticated;
grant update (parent_id, name, sort_order) on public.categories to authenticated;
grant insert (business_id, category_id, name, description, material, purity, huid, weight_grams,
              attributes, tags, status, verified_fields) on public.products to authenticated;
grant update (category_id, name, description, material, purity, huid, weight_grams,
              attributes, tags, status, verified_fields) on public.products to authenticated;
grant insert (business_id, product_id, path, thumb_path, width, height, bytes, sort_order)
  on public.product_images to authenticated;
grant update (sort_order) on public.product_images to authenticated;

create policy categories_read on public.categories for select to authenticated using (public.is_member(business_id));
create policy categories_add on public.categories for insert to authenticated with check (public.is_member(business_id));
create policy categories_edit on public.categories for update to authenticated
  using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy categories_remove on public.categories for delete to authenticated using (public.is_member(business_id, true));

create policy products_read on public.products for select to authenticated using (public.is_member(business_id));
create policy products_add on public.products for insert to authenticated with check (public.is_member(business_id));
create policy products_edit on public.products for update to authenticated
  using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy products_remove on public.products for delete to authenticated using (public.is_member(business_id, true));

create policy product_images_read on public.product_images for select to authenticated using (public.is_member(business_id));
create policy product_images_add on public.product_images for insert to authenticated with check (public.is_member(business_id));
create policy product_images_edit on public.product_images for update to authenticated
  using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy product_images_remove on public.product_images for delete to authenticated using (public.is_member(business_id));

-- ---------------------------------------------------------------
-- Persistent product memory: the read model future AI agents reason over.
-- Verified facts only; suggestions kept separate; missing details never block saving.
-- ---------------------------------------------------------------
create view public.product_memory with (security_invoker = true) as
select
  p.id,
  p.business_id,
  b.type as business_type,
  p.material,
  p.status,
  coalesce((select jsonb_object_agg(f, to_jsonb(p) -> f) from unnest(p.verified_fields) f), '{}'::jsonb) as verified_facts,
  p.ai_suggestions as suggestions,
  array_remove(array[
    case when p.material in ('gold', 'silver') and p.purity is null then 'purity' end,
    case when p.material = 'gold' and p.huid is null then 'huid' end,
    case when p.material in ('gold', 'silver') and p.weight_grams is null then 'weight_grams' end,
    case when b.type = 'artificial' and p.attributes = '{}'::jsonb then 'attributes' end,
    case when p.description = '' then 'description' end,
    case when p.category_id is null then 'category_id' end,
    case when not exists (select 1 from public.product_images i where i.product_id = p.id) then 'photo' end
  ], null) as missing_information,
  (select count(*) from public.product_images i where i.product_id = p.id)::int as photo_count,
  p.updated_at
from public.products p
join public.businesses b on b.id = p.business_id;

revoke all on table public.product_memory from public, anon, authenticated;
grant select on table public.product_memory to authenticated;

-- ---------------------------------------------------------------
-- Private photo bucket: <business_id>/<product_id>/<uuid>.webp (+ -thumb.webp)
-- ---------------------------------------------------------------
insert into storage.buckets (id, name) values ('product-images', 'product-images');
do $$
begin
  -- Limits live in columns added by Supabase's storage service; set them when present.
  if exists (select 1 from information_schema.columns
             where table_schema = 'storage' and table_name = 'buckets' and column_name = 'file_size_limit') then
    execute $q$update storage.buckets
               set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/webp']
               where id = 'product-images'$q$;
  end if;
end $$;

-- Read/upload/delete only inside your own business folder, and only for an existing product of it.
-- objects.name must be qualified: inside the subquery a bare `name` would mean products.name.
-- No update policy: files are never overwritten.
create policy product_images_files_read on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and exists (
    select 1 from public.products p
    where p.business_id::text = (storage.foldername(objects.name))[1]
      and p.id::text = (storage.foldername(objects.name))[2]));
create policy product_images_files_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and exists (
    select 1 from public.products p
    where p.business_id::text = (storage.foldername(objects.name))[1]
      and p.id::text = (storage.foldername(objects.name))[2]));
create policy product_images_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and exists (
    select 1 from public.products p
    where p.business_id::text = (storage.foldername(objects.name))[1]
      and p.id::text = (storage.foldername(objects.name))[2]));
