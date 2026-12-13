-- 0008: account security (D-045 to D-050).
--  * rate_limits + rate_limit_hit(): a shared brute-force counter, callable ONLY with the service role key
--    (never by browsers), so one user can't lock another out by guessing counter keys.
--  * delete_my_account(): lets a signed-in user permanently delete their own account and everything it owns.
-- Both are optional: the app degrades gracefully if this migration hasn't been run (in-memory rate limits only,
-- and account deletion falls back to the service role key or asks the user to contact support).
--  * Privacy hardening found in the audit: creator_profiles was readable by everyone, including the private
--    payout_account_ref column. It is now readable only by its owner, admins, or when the creator has a published
--    character. The logged-out role (anon) loses all table access; the app never uses it for data.
-- Safe to run more than once.

create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 0
);
alter table public.rate_limits enable row level security;
-- No policies: nobody except the service role (which bypasses RLS) can read or write it.
revoke all on public.rate_limits from public;
revoke all on public.rate_limits from anon;
revoke all on public.rate_limits from authenticated;

create or replace function public.rate_limit_hit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hits integer;
begin
  if p_key is null or length(p_key) > 200 or p_limit < 1 or p_window_seconds < 1 then
    return true;
  end if;
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update
    set hits = case when r.window_start + make_interval(secs => p_window_seconds) <= now() then 1 else r.hits + 1 end,
        window_start = case when r.window_start + make_interval(secs => p_window_seconds) <= now() then now() else r.window_start end
  returning hits into v_hits;
  -- Housekeeping: now and then drop counters that expired long ago.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  return v_hits <= p_limit;
end;
$$;
revoke all on function public.rate_limit_hit(text, integer, integer) from public;
revoke all on function public.rate_limit_hit(text, integer, integer) from anon;
revoke all on function public.rate_limit_hit(text, integer, integer) from authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant usage on schema public to service_role';
    execute 'grant select, insert, update, delete on public.rate_limits to service_role';
    execute 'grant execute on function public.rate_limit_hit(text, integer, integer) to service_role';
  end if;
end $$;

-- Self-serve account deletion. Everything the user owns is removed by the foreign keys' ON DELETE CASCADE.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;
revoke all on function public.delete_my_account() from public;
revoke all on function public.delete_my_account() from anon;
grant execute on function public.delete_my_account() to authenticated;

-- Privacy audit fixes (D-049) ---------------------------------------------------------------------------
drop policy if exists creator_profiles_select on public.creator_profiles;
create policy creator_profiles_select on public.creator_profiles for select using (
  user_id = auth.uid()
  or public.is_admin()
  or exists (
    select 1 from public.published_characters p
    where p.creator_id = creator_profiles.user_id and p.status = 'published'
  )
);

-- The browser never reads tables as a logged-out visitor, so remove that access entirely (RLS stays as a second lock).
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;
