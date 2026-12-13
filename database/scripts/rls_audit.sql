-- Row-level security audit. Read-only: it changes nothing.
-- Run in the Supabase SQL editor (Dashboard > SQL Editor). Every result should look like the "expect" notes.

-- 1) Tables in the public schema WITHOUT row-level security.  expect: zero rows
select c.relname as table_without_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
order by 1;

-- 2) Tables with RLS on but no policy at all (locked to everyone except the service role).
--    expect: only rate_limits (and any other service-role-only table you add on purpose)
select c.relname as locked_table_no_policies
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
  and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)
order by 1;

-- 3) Policies that let EVERYONE (including logged-out visitors) in, or that don't check ownership.
--    expect: zero rows unless you deliberately published something (e.g. a public marketplace listing)
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and (qual is null or qual = 'true' or with_check = 'true' or 'public' = any (roles) or 'anon' = any (roles))
order by tablename, policyname;

-- 4) Everything the logged-out role (anon) and logged-in role (authenticated) may do on each table.
--    expect: anon has no rows here; authenticated has only what the app needs.
select grantee, table_name, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
group by grantee, table_name
order by grantee, table_name;

-- 5) Functions the logged-out role can call.  expect: none of ours (rate_limit_hit, delete_my_account, current_plan, ...)
select p.proname as function_callable_by_anon
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
order by 1;

-- 6) Is migration 0008 applied?  expect: both rows true
select to_regclass('public.rate_limits') is not null as rate_limits_table,
       to_regprocedure('public.delete_my_account()') is not null as delete_my_account_function;
