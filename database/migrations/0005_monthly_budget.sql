-- 0005: global monthly AI spend (D-031).
-- Row-level security lets a user read only their own usage rows, so the app-wide monthly total is
-- computed by this SECURITY DEFINER function. It returns only one aggregate number (USD), never rows.
-- The app stops calling real AI providers once this total reaches SAMIAM_MONTHLY_AI_BUDGET_USD (default 10).

create index if not exists usage_transactions_created_idx on public.usage_transactions (created_at);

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
  -- Calendar month in UTC.
  v_start := (date_trunc('month', now() at time zone 'utc') at time zone 'utc');

  select coalesce(sum(
    case
      -- Stored estimate (millionths of a dollar).
      when u.cost_micros > 0 then u.cost_micros::numeric
      -- Free built-in providers cost nothing.
      when coalesce(u.metadata->>'provider', '') in ('standin', 'echo') then 0
      -- No stored cost but token counts exist: estimate from the per-model list prices (USD per 1M tokens,
      -- which equal micro-dollars per token). Unknown models use the highest listed price.
      when tokens.input_tokens + tokens.output_tokens > 0 then
        tokens.input_tokens * prices.input_price + tokens.output_tokens * prices.output_price
      else 0
    end
  ), 0)
  into v_micros
  from public.usage_transactions u
  cross join lateral (
    select
      case when u.metadata->>'input_tokens' ~ '^[0-9]{1,12}$' then (u.metadata->>'input_tokens')::numeric else 0 end as input_tokens,
      case when u.metadata->>'output_tokens' ~ '^[0-9]{1,12}$' then (u.metadata->>'output_tokens')::numeric else 0 end as output_tokens
  ) tokens
  cross join lateral (
    select
      case u.metadata->>'model'
        when 'gemini-2.5-flash-lite' then 0.10
        when 'gpt-4o-mini' then 0.15
        else 0.40
      end as input_price,
      case u.metadata->>'model'
        when 'gemini-2.5-flash-lite' then 0.40
        when 'gpt-4o-mini' then 0.60
        else 1.60
      end as output_price
  ) prices
  where u.created_at >= v_start
    and u.kind in ('chat', 'memory', 'voice', 'video');

  return round(v_micros / 1000000, 6);
end;
$$;

revoke all on function public.monthly_ai_spend_usd() from public;
revoke all on function public.monthly_ai_spend_usd() from anon;
grant execute on function public.monthly_ai_spend_usd() to authenticated;
