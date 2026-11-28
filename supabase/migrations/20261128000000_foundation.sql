-- Phase 1 foundation: businesses, membership, separation rules, keep-alive.
-- Apply to the live project only after owner approval.

-- ---------------------------------------------------------------
-- Businesses and membership
-- ---------------------------------------------------------------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  type text not null check (type in ('gold_silver', 'artificial')),
  created_at timestamptz not null default now()
);

create table public.user_business (
  user_id uuid not null references auth.users (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  primary key (user_id, business_id)
);

alter table public.businesses enable row level security;
alter table public.user_business enable row level security;

-- Supabase grants all table privileges to anon/authenticated by default.
-- Phase 1: logged-out users get nothing; logged-in users may only read.
revoke all on table public.businesses, public.user_business from public, anon, authenticated;
grant select on table public.businesses, public.user_business to authenticated;

create policy member_reads_business on public.businesses
  for select to authenticated
  using (id in (select ub.business_id from public.user_business ub where ub.user_id = auth.uid()));

create policy user_reads_own_links on public.user_business
  for select to authenticated
  using (user_id = auth.uid());

-- No insert/update/delete policies or grants: the app cannot change these tables.

insert into public.businesses (slug, name, type) values
  ('neeraj', 'Neeraj Jewellers', 'gold_silver'),
  ('radha-krishna', 'Radha Krishna Jewellers', 'artificial');

-- ---------------------------------------------------------------
-- Keep-alive (best-effort protection against free-plan pausing)
-- ---------------------------------------------------------------
create table public.heartbeat (
  id int primary key check (id = 1),
  at timestamptz not null
);
insert into public.heartbeat values (1, now());
alter table public.heartbeat enable row level security;  -- no policies
revoke all on table public.heartbeat from public, anon, authenticated;

create function public.keepalive()
  returns void
  language sql
  volatile
  security definer
  set search_path = ''
as $$
  update public.heartbeat set at = now() where id = 1;
$$;

-- Supabase grants EXECUTE on new public functions to anon/authenticated by default,
-- so revoking from PUBLIC alone is not enough.
revoke execute on function public.keepalive() from public, anon, authenticated;
grant execute on function public.keepalive() to anon;
