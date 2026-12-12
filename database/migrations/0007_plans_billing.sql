-- 0007: plans and Stripe billing (D-037, D-038).
-- The user's plan comes from public.subscriptions, which users can READ (own rows) but never write:
-- row-level security has no insert/update policy for them. Only the Stripe webhook writes it, using the
-- service role key on the server. A user with no active subscription is on the Free plan.
-- Safe to run more than once.

alter table public.subscriptions add column if not exists customer_ref text;
alter table public.subscriptions add column if not exists price_id text;

-- One row per Stripe subscription, so webhook retries update instead of duplicating.
create unique index if not exists subscriptions_provider_ref_key on public.subscriptions (provider, provider_ref);
create index if not exists subscriptions_customer_idx on public.subscriptions (customer_ref);

do $$ begin
  alter table public.subscriptions add constraint subscriptions_plan_check check (plan in ('free', 'plus', 'pro'));
exception when duplicate_object then null;
end $$;

-- The signed-in user's plan: the best plan among active, trialing or past_due (Stripe's retry window)
-- subscriptions; otherwise 'free'. Mirrors effectivePlanId() in packages/payments.
create or replace function public.current_plan()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select case when bool_or(s.plan = 'pro') then 'pro' when bool_or(s.plan = 'plus') then 'plus' end
       from public.subscriptions s
      where s.user_id = auth.uid()
        and s.status in ('active', 'trialing', 'past_due')),
    'free');
$$;

revoke all on function public.current_plan() from public;
revoke all on function public.current_plan() from anon;
grant execute on function public.current_plan() to authenticated;

-- Estimated cost of one usage row in micro-dollars: stored cost when present, 0 for free built-in
-- providers, otherwise tokens x list price (USD per 1M tokens = micro-dollars per token).
-- Unknown models use the highest listed price. Mirrors usageRowCostMicros() in apps/web.
create or replace function public.usage_row_cost_micros(p_cost bigint, p_meta jsonb)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when p_cost > 0 then p_cost::numeric
    when coalesce(p_meta->>'provider', '') in ('standin', 'echo') then 0
    else
      (case when p_meta->>'input_tokens' ~ '^[0-9]{1,12}$' then (p_meta->>'input_tokens')::numeric else 0 end)
        * (case p_meta->>'model' when 'gpt-6-luna' then 0.10 when 'gemini-2.5-flash-lite' then 0.10 when 'gpt-4o-mini' then 0.15 else 0.40 end)
      + (case when p_meta->>'output_tokens' ~ '^[0-9]{1,12}$' then (p_meta->>'output_tokens')::numeric else 0 end)
        * (case p_meta->>'model' when 'gpt-6-luna' then 0.50 when 'gemini-2.5-flash-lite' then 0.40 when 'gpt-4o-mini' then 0.60 else 1.60 end)
  end;
$$;

-- App-wide monthly total (replaces the 0005 version; same behavior, adds gpt-6-luna prices).
create or replace function public.monthly_ai_spend_usd()
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start timestamptz;
  v_micros numeric;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  v_start := (date_trunc('month', now() at time zone 'utc') at time zone 'utc');
  select coalesce(sum(public.usage_row_cost_micros(u.cost_micros, u.metadata)), 0)
    into v_micros
    from public.usage_transactions u
   where u.created_at >= v_start
     and u.kind in ('chat', 'memory', 'voice', 'video');
  return round(v_micros / 1000000, 6);
end;
$$;

-- The signed-in user's own estimated AI cost this UTC month (per-user plan budget).
create or replace function public.my_monthly_ai_spend_usd()
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_start timestamptz;
  v_micros numeric;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  v_start := (date_trunc('month', now() at time zone 'utc') at time zone 'utc');
  select coalesce(sum(public.usage_row_cost_micros(u.cost_micros, u.metadata)), 0)
    into v_micros
    from public.usage_transactions u
   where u.user_id = v_uid
     and u.created_at >= v_start
     and u.kind in ('chat', 'memory');
  return round(v_micros / 1000000, 6);
end;
$$;

revoke all on function public.my_monthly_ai_spend_usd() from public;
revoke all on function public.my_monthly_ai_spend_usd() from anon;
grant execute on function public.my_monthly_ai_spend_usd() to authenticated;
revoke all on function public.usage_row_cost_micros(bigint, jsonb) from public;
revoke all on function public.usage_row_cost_micros(bigint, jsonb) from anon;
grant execute on function public.usage_row_cost_micros(bigint, jsonb) to authenticated;

-- The webhook writes subscriptions with the service role (which bypasses RLS). Projects created with
-- auto-grant off also need explicit table grants for it.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant usage on schema public to service_role';
    execute 'grant select, insert, update on public.subscriptions to service_role';
  end if;
end $$;
