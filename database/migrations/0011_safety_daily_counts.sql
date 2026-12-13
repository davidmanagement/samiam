-- 0011: anonymous daily counts of crisis referrals (D-059), for legally required reporting
-- (California SB 243 asks operators to report on crisis-referral notifications).
--
-- Privacy by design: the table holds ONLY a day (UTC), a kind, and a count. No user id, no conversation or message id,
-- no message content, no IP address, no timestamp finer than the day, and nothing that links a row to an account.
-- The counting function takes only the kind.
--
-- Access: row-level security is on. Only admins (public.is_admin()) can read it through the API; the service role
-- bypasses RLS as usual. Nobody can write the table directly; counting goes through record_safety_event().
-- Idempotent and safe to run more than once. Apply by hand after 0010; the app works without it (counting is skipped).

create table if not exists public.safety_daily_counts (
  day date not null,
  kind text not null check (kind in ('crisis_referral')),
  count integer not null default 0 check (count >= 0),
  primary key (day, kind)
);

alter table public.safety_daily_counts enable row level security;

revoke all on public.safety_daily_counts from public;
revoke all on public.safety_daily_counts from anon;
revoke all on public.safety_daily_counts from authenticated;
grant select on public.safety_daily_counts to authenticated;

drop policy if exists safety_daily_counts_admin_select on public.safety_daily_counts;
create policy safety_daily_counts_admin_select on public.safety_daily_counts
  for select to authenticated using (public.is_admin());

-- Adds one to today's (UTC) counter for the given kind. SECURITY DEFINER so app users can count without being able
-- to read or change the table. Unknown kinds are ignored.
create or replace function public.record_safety_event(p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_kind is null or p_kind not in ('crisis_referral') then
    return;
  end if;
  insert into public.safety_daily_counts as c (day, kind, count)
  values ((now() at time zone 'utc')::date, p_kind, 1)
  on conflict (day, kind) do update set count = c.count + 1;
end;
$$;

revoke all on function public.record_safety_event(text) from public;
revoke all on function public.record_safety_event(text) from anon;
grant execute on function public.record_safety_event(text) to authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant select on public.safety_daily_counts to service_role';
    execute 'grant execute on function public.record_safety_event(text) to service_role';
  end if;
end $$;

-- How to verify (Supabase SQL editor; read-only).
-- 1) Columns: expect exactly day, kind, count (no user or message columns).
-- select column_name from information_schema.columns where table_schema = 'public' and table_name = 'safety_daily_counts' order by 1;
-- 2) RLS on: expect true.
-- select relrowsecurity from pg_class where oid = 'public.safety_daily_counts'::regclass;
-- 3) Privileges: expect anon_select = false, anon_execute = false, authenticated_insert = false.
-- select has_table_privilege('anon', 'public.safety_daily_counts', 'select') as anon_select,
--        has_function_privilege('anon', 'public.record_safety_event(text)', 'execute') as anon_execute,
--        has_table_privilege('authenticated', 'public.safety_daily_counts', 'insert') as authenticated_insert;
-- 4) Policies: expect one row, safety_daily_counts_admin_select, with qual containing is_admin().
-- select policyname, cmd, roles, qual from pg_policies where schemaname = 'public' and tablename = 'safety_daily_counts';
-- 5) Totals for a report (as an admin or in the SQL editor):
-- select day, kind, count from public.safety_daily_counts order by day, kind;
