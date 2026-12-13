-- 0010: stop logged-out visitors (anon) from calling three internal functions (D-058).
--   handle_new_user()  trigger that creates a profile when a user signs up
--   set_updated_at()   trigger that stamps updated_at on row updates
--   is_admin()         helper used inside row-level security policies
-- Postgres grants EXECUTE on every new function to PUBLIC by default, and every role (including anon) is a member
-- of PUBLIC. Migration 0008 revoked anon's own grants, but anon could still call these through PUBLIC.
--
-- What is kept, so the app and triggers keep working:
--   * Triggers do not need the caller to hold EXECUTE on the trigger function (checked when the trigger is created,
--     not when it fires). Verified in tests: sign-up still creates the profile and updates still stamp updated_at.
--   * is_admin() IS checked against the querying role, because RLS policies call it. Revoking PUBLIC would also take
--     it from signed-in users, so it is granted back to authenticated explicitly.
--   * The owner (postgres) and the service role keep their access.
-- Idempotent and safe to run more than once. Not run by the app or CI against Supabase; apply it by hand.

do $$
declare
  fn text;
begin
  foreach fn in array array['public.handle_new_user()', 'public.set_updated_at()', 'public.is_admin()'] loop
    if to_regprocedure(fn) is not null then
      execute 'revoke execute on function ' || fn || ' from public';
      if exists (select 1 from pg_roles where rolname = 'anon') then
        execute 'revoke execute on function ' || fn || ' from anon';
      end if;
    end if;
  end loop;

  if to_regprocedure('public.is_admin()') is not null
     and exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.is_admin() to authenticated';
  end if;
end $$;

-- How to verify (Supabase SQL editor; read-only). Expect three rows:
--   handle_new_user  anon_can_execute = false
--   is_admin         anon_can_execute = false, authenticated_can_execute = true
--   set_updated_at   anon_can_execute = false
--
-- select p.proname,
--        has_function_privilege('anon', p.oid, 'execute') as anon_can_execute,
--        has_function_privilege('authenticated', p.oid, 'execute') as authenticated_can_execute,
--        p.proacl
-- from pg_proc p
-- join pg_namespace n on n.oid = p.pronamespace
-- where n.nspname = 'public' and p.proname in ('handle_new_user', 'is_admin', 'set_updated_at')
-- order by p.proname;
--
-- Then sign up a test account and confirm its profile row appears (the handle_new_user trigger still fires).
