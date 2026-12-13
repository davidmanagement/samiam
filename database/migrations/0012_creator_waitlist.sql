-- 0012: creator waitlist applications and brand interest (D-061).
--
-- /creators is a waitlist and application only: the creator program is planned, not live.
-- These tables hold NO likeness, voice, photos, ID documents or payment details, by design.
--
-- Access (row-level security on for both tables):
--   * anon and authenticated may INSERT only (the public forms submit with the public anon key).
--   * only admins (public.is_admin(), from 0001) may SELECT. Nobody can UPDATE or DELETE through the API;
--     admins manage status in the Supabase dashboard / SQL editor.
--   * insert checks require the consent boxes to be ticked and cap field lengths (spam / abuse limits).
-- The service role bypasses RLS as usual.
-- Idempotent and safe to run more than once.

create table if not exists public.creator_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  email text not null check (char_length(email) between 3 and 200 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  platform text not null check (char_length(btrim(platform)) between 1 and 60),
  handle text not null check (char_length(btrim(handle)) between 1 and 120),
  audience_size text not null check (char_length(btrim(audience_size)) between 1 and 60),
  category text not null check (char_length(btrim(category)) between 1 and 80),
  why text not null check (char_length(btrim(why)) between 1 and 2000),
  age_confirmed boolean not null check (age_confirmed),
  likeness_authorized boolean not null check (likeness_authorized),
  contact_ok boolean not null check (contact_ok),
  status text not null default 'new' check (status in ('new', 'contacted', 'loi', 'declined'))
);

create table if not exists public.brand_interest (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  company text not null check (char_length(btrim(company)) between 1 and 160),
  contact_name text not null check (char_length(btrim(contact_name)) between 1 and 120),
  email text not null check (char_length(email) between 3 and 200 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  use_case text not null check (char_length(btrim(use_case)) between 1 and 2000),
  status text not null default 'new' check (status in ('new', 'contacted', 'declined'))
);

create index if not exists creator_applications_created_idx on public.creator_applications (created_at desc);
create index if not exists brand_interest_created_idx on public.brand_interest (created_at desc);

alter table public.creator_applications enable row level security;
alter table public.brand_interest enable row level security;

revoke all on public.creator_applications from public, anon, authenticated;
revoke all on public.brand_interest from public, anon, authenticated;
grant insert on public.creator_applications to anon, authenticated;
grant insert on public.brand_interest to anon, authenticated;
grant select on public.creator_applications to authenticated;
grant select on public.brand_interest to authenticated;

-- Insert: anyone may submit, but only with the consent boxes ticked (also enforced by the check constraints).
drop policy if exists creator_applications_insert on public.creator_applications;
create policy creator_applications_insert on public.creator_applications
  for insert to anon, authenticated
  with check (age_confirmed and likeness_authorized and contact_ok);

drop policy if exists brand_interest_insert on public.brand_interest;
create policy brand_interest_insert on public.brand_interest
  for insert to anon, authenticated
  with check (true);

-- Read: admins only.
drop policy if exists creator_applications_admin_select on public.creator_applications;
create policy creator_applications_admin_select on public.creator_applications
  for select to authenticated using (public.is_admin());

drop policy if exists brand_interest_admin_select on public.brand_interest;
create policy brand_interest_admin_select on public.brand_interest
  for select to authenticated using (public.is_admin());

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant select, insert, update, delete on public.creator_applications to service_role';
    execute 'grant select, insert, update, delete on public.brand_interest to service_role';
  end if;
end $$;

-- How to verify (Supabase SQL editor; read-only).
-- 1) RLS on: expect true, true.
-- select relrowsecurity from pg_class where oid in ('public.creator_applications'::regclass, 'public.brand_interest'::regclass);
-- 2) Privileges: expect anon_insert = true, anon_select = false, anon_update = false, anon_delete = false (both tables).
-- select t, has_table_privilege('anon', t, 'insert') as anon_insert, has_table_privilege('anon', t, 'select') as anon_select,
--        has_table_privilege('anon', t, 'update') as anon_update, has_table_privilege('anon', t, 'delete') as anon_delete
--   from unnest(array['public.creator_applications', 'public.brand_interest']) t;
-- 3) Policies: expect insert (anon, authenticated) and admin select (authenticated, qual contains is_admin()) per table.
-- select tablename, policyname, cmd, roles, qual, with_check from pg_policies
--  where schemaname = 'public' and tablename in ('creator_applications', 'brand_interest') order by 1, 2;
-- 4) Review submissions (SQL editor or as an admin):
-- select * from public.creator_applications order by created_at desc;
-- select * from public.brand_interest order by created_at desc;
