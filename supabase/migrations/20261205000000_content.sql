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
