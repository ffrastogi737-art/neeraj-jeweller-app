-- Run ONCE in the Supabase SQL Editor, after the owner user exists
-- (Authentication -> Users -> Add user). Not a migration.
-- Replace the placeholder with the owner's email before running.
insert into public.user_business (user_id, business_id, role)
select u.id, b.id, 'owner'
from auth.users u
cross join public.businesses b
where u.email = 'OWNER_EMAIL_HERE'
on conflict do nothing;

-- Expect 2 rows:
select b.name, ub.role
from public.user_business ub
join public.businesses b on b.id = ub.business_id
join auth.users u on u.id = ub.user_id
where u.email = 'OWNER_EMAIL_HERE';
