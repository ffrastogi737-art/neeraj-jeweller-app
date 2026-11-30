-- STEP 2 of 3: applies Phase 2 (catalogue) and the content tables in ONE transaction: all or nothing.
begin;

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

-- Marketing step 1: content workflow data model (brand profile, posts, owner approvals, schedule).
-- No AI and no publishing code yet. Apply to the live project only after owner approval,
-- and only after the Phase 2 catalogue migration.
--
-- Post (content_items.status):
--   draft <-> in_review          the app may move freely between these two
--   in_review -> approved | rejected, and approved | rejected | in_review -> draft
--                                 only through the owner's row in public.approvals,
--                                 recorded for the exact text version the owner saw.
--   Text, product, channel, format and language change only in draft or in_review,
--   and every change bumps `version`, so an older approval can never cover newer text.
-- Scheduled post (scheduled_posts.status):
--   pending -> queued -> publishing -> published | failed     written by the backend publisher only
--   pending -> cancelled                                     the owner, or automatically when an
--                                                            approval is withdrawn
--   The publisher must re-check that the post is still approved before it publishes.

-- ---------------------------------------------------------------
-- Brand profile: one per business, edited by the owner only.
-- ---------------------------------------------------------------
create table public.brand_profiles (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  tone text not null default '' check (length(tone) <= 500),
  languages text[] not null default array['en', 'hi', 'hinglish']
    check (cardinality(languages) between 1 and 3 and languages <@ array['en', 'hi', 'hinglish']),
  festivals text[] not null default '{}' check (cardinality(festivals) <= 50),
  -- Claims the owner never wants made for this shop (checked by the future validation service).
  never_say text[] not null default '{}' check (cardinality(never_say) <= 50),
  default_hashtags text[] not null default '{}' check (cardinality(default_hashtags) <= 30),
  updated_at timestamptz not null default now()
);
create trigger brand_profiles_touch before update on public.brand_profiles
  for each row execute function public.touch_updated_at();

-- Owner's answers (29 Nov 2026): captions in English, Hindi and Hinglish; Diwali and Dhanteras matter most.
insert into public.brand_profiles (business_id, festivals)
select id, array['Diwali', 'Dhanteras'] from public.businesses;

-- ---------------------------------------------------------------
-- Posts. Limits follow Meta's media reference: caption up to 2,200 characters, 30 hashtags.
-- ---------------------------------------------------------------
create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid,
  channel text not null check (channel in ('instagram', 'facebook', 'google_business')),
  format text not null default 'image' check (format in ('image', 'carousel', 'reel', 'story', 'text')),
  language text not null default 'en' check (language in ('en', 'hi', 'hinglish')),
  caption text not null default '' check (length(caption) <= 2200),
  hashtags text[] not null default '{}' check (cardinality(hashtags) <= 30),
  status text not null default 'draft' check (status in ('draft', 'in_review', 'approved', 'rejected')),
  source text not null default 'owner' check (source in ('owner', 'ai')),
  version int not null default 1 check (version >= 1),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  -- A post can only use a product of its own shop; a product in use is archived, not deleted.
  foreign key (product_id, business_id) references public.products (id, business_id) on delete restrict,
  -- Google Business Profile has no reels or stories.
  check (channel <> 'google_business' or format in ('image', 'text'))
);
create index content_items_business_updated on public.content_items (business_id, updated_at desc);

-- ---------------------------------------------------------------
-- Owner approvals: append-only decision record.
-- ---------------------------------------------------------------
create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  business_id uuid not null,
  content_id uuid not null,
  content_version int not null,
  decision text not null check (decision in ('approved', 'changes_requested', 'rejected')),
  note text not null default '' check (length(note) <= 500),
  decided_by uuid default auth.uid() references auth.users (id) on delete set null,
  decided_at timestamptz not null default now(),
  foreign key (content_id, business_id) references public.content_items (id, business_id) on delete cascade
);
create index approvals_content_latest on public.approvals (content_id, seq desc);

-- ---------------------------------------------------------------
-- Scheduled posts. Result columns are written by the backend publisher only.
-- ---------------------------------------------------------------
create table public.scheduled_posts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  content_id uuid not null,
  scheduled_for timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'queued', 'publishing', 'published', 'failed', 'cancelled')),
  idempotency_key uuid not null default gen_random_uuid() unique,
  platform_post_id text check (length(platform_post_id) <= 200),
  attempts int not null default 0 check (attempts >= 0),
  last_error text check (length(last_error) <= 2000),
  published_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (content_id, business_id) references public.content_items (id, business_id) on delete restrict,
  check (status <> 'published' or (platform_post_id is not null and published_at is not null))
);
-- One live schedule per post, so it can never be published twice by mistake.
create unique index scheduled_posts_one_active on public.scheduled_posts (content_id)
  where status in ('pending', 'queued', 'publishing');
create index scheduled_posts_due on public.scheduled_posts (scheduled_for) where status = 'pending';
create trigger scheduled_posts_touch before update on public.scheduled_posts
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------
create function public.content_items_guard()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
declare
  last_decision text;
  last_version int;
begin
  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'in_review') then
      raise exception 'A new post starts as a draft or in review' using errcode = 'insufficient_privilege';
    end if;
    new.version := 1;
    return new;
  end if;

  new.version := old.version;
  if (new.product_id, new.channel, new.format, new.language, new.caption, new.hashtags)
     is distinct from (old.product_id, old.channel, old.format, old.language, old.caption, old.hashtags) then
    if old.status not in ('draft', 'in_review') then
      raise exception 'An approved or rejected post cannot be edited; request changes first'
        using errcode = 'check_violation';
    end if;
    new.version := old.version + 1;
  end if;

  if new.status is distinct from old.status
     and not (old.status = 'draft' and new.status = 'in_review')
     and not (old.status = 'in_review' and new.status = 'draft') then
    -- Any other move must match the owner's latest decision on this exact version.
    select a.decision, a.content_version into last_decision, last_version
      from public.approvals a where a.content_id = new.id order by a.seq desc limit 1;
    if last_version is distinct from new.version
       or last_decision is distinct from (case new.status
            when 'approved' then 'approved' when 'rejected' then 'rejected'
            when 'draft' then 'changes_requested' else 'none' end) then
      raise exception 'Only the owner''s approval can change this post''s status'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.content_items_guard() from public, anon, authenticated;
create trigger content_items_guard before insert or update on public.content_items
  for each row execute function public.content_items_guard();
create trigger content_items_touch before update on public.content_items
  for each row execute function public.touch_updated_at();

create function public.approvals_validate()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
declare
  c record;
begin
  if tg_op = 'UPDATE' then
    raise exception 'Approvals are a permanent record' using errcode = 'insufficient_privilege';
  end if;
  select ci.status, ci.version into c
    from public.content_items ci where ci.id = new.content_id and ci.business_id = new.business_id;
  if not found then
    raise exception 'Post not found in this business' using errcode = 'foreign_key_violation';
  end if;
  if new.content_version <> c.version then
    raise exception 'This post has changed since you opened it; review the new version'
      using errcode = 'check_violation';
  end if;
  if new.decision in ('approved', 'rejected') and c.status <> 'in_review' then
    raise exception 'Only a post in review can be approved or rejected' using errcode = 'check_violation';
  end if;
  if new.decision = 'changes_requested' and c.status = 'draft' then
    raise exception 'This post is already a draft' using errcode = 'check_violation';
  end if;
  new.decided_at := now();
  return new;
end $$;
revoke execute on function public.approvals_validate() from public, anon, authenticated;
create trigger approvals_validate before insert or update on public.approvals
  for each row execute function public.approvals_validate();

-- Apply the decision to the post; a withdrawn approval also cancels its pending schedule.
create function public.approvals_apply()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  update public.content_items
     set status = case new.decision when 'approved' then 'approved' when 'rejected' then 'rejected' else 'draft' end
   where id = new.content_id;
  if new.decision <> 'approved' then
    update public.scheduled_posts set status = 'cancelled'
     where content_id = new.content_id and status = 'pending';
  end if;
  return null;
end $$;
revoke execute on function public.approvals_apply() from public, anon, authenticated;
create trigger approvals_apply after insert on public.approvals
  for each row execute function public.approvals_apply();

create function public.scheduled_posts_guard()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
declare
  app boolean := current_user = 'authenticated';  -- the PWA; the backend publisher runs as service_role
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.content_items ci
                   where ci.id = new.content_id and ci.business_id = new.business_id and ci.status = 'approved') then
      raise exception 'Only an approved post can be scheduled' using errcode = 'check_violation';
    end if;
    if app and new.scheduled_for < now() then
      raise exception 'Choose a time in the future' using errcode = 'check_violation';
    end if;
    return new;
  end if;

  if app then
    if old.status <> 'pending' then
      raise exception 'Only a pending post can be changed' using errcode = 'check_violation';
    end if;
    if new.status not in ('pending', 'cancelled') then
      raise exception 'The app can only cancel a scheduled post' using errcode = 'insufficient_privilege';
    end if;
    if new.scheduled_for is distinct from old.scheduled_for and new.scheduled_for < now() then
      raise exception 'Choose a time in the future' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.scheduled_posts_guard() from public, anon, authenticated;
create trigger scheduled_posts_guard before insert or update on public.scheduled_posts
  for each row execute function public.scheduled_posts_guard();

-- ---------------------------------------------------------------
-- Row-level security and least-privilege grants
-- ---------------------------------------------------------------
alter table public.brand_profiles enable row level security;
alter table public.content_items enable row level security;
alter table public.approvals enable row level security;
alter table public.scheduled_posts enable row level security;

revoke all on table public.brand_profiles, public.content_items, public.approvals, public.scheduled_posts
  from public, anon, authenticated;
grant select on table public.brand_profiles, public.content_items, public.approvals, public.scheduled_posts
  to authenticated;
grant update (tone, languages, festivals, never_say, default_hashtags) on public.brand_profiles to authenticated;
-- source, version, created_by and timestamps are not writable from the app.
grant insert (business_id, product_id, channel, format, language, caption, hashtags, status)
  on public.content_items to authenticated;
grant update (product_id, channel, format, language, caption, hashtags, status) on public.content_items to authenticated;
grant delete on public.content_items to authenticated;
-- Approvals: insert only, never update or delete.
grant insert (business_id, content_id, content_version, decision, note) on public.approvals to authenticated;
-- Scheduled posts: the app creates, re-times or cancels; result columns belong to the publisher.
grant insert (business_id, content_id, scheduled_for) on public.scheduled_posts to authenticated;
grant update (scheduled_for, status) on public.scheduled_posts to authenticated;

create policy brand_profiles_read on public.brand_profiles for select to authenticated
  using (public.is_member(business_id));
create policy brand_profiles_edit on public.brand_profiles for update to authenticated
  using (public.is_member(business_id, true)) with check (public.is_member(business_id, true));

create policy content_items_read on public.content_items for select to authenticated
  using (public.is_member(business_id));
create policy content_items_add on public.content_items for insert to authenticated
  with check (public.is_member(business_id));
create policy content_items_edit on public.content_items for update to authenticated
  using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy content_items_remove on public.content_items for delete to authenticated
  using (public.is_member(business_id, true));

-- Only the owner decides, schedules or cancels.
create policy approvals_read on public.approvals for select to authenticated
  using (public.is_member(business_id));
create policy approvals_add on public.approvals for insert to authenticated
  with check (public.is_member(business_id, true));

create policy scheduled_posts_read on public.scheduled_posts for select to authenticated
  using (public.is_member(business_id));
create policy scheduled_posts_add on public.scheduled_posts for insert to authenticated
  with check (public.is_member(business_id, true));
create policy scheduled_posts_edit on public.scheduled_posts for update to authenticated
  using (public.is_member(business_id, true)) with check (public.is_member(business_id, true));

commit;
