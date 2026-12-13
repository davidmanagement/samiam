-- 0009: Founding Member Pass redemption (D-051).
-- A Gumroad license key, verified by the server against Gumroad's API, can be redeemed ONCE by ONE account for
-- 12 months of Plus. The entitlement is a normal subscriptions row (provider 'gumroad', provider_ref 'gumroad:<key hash>')
-- that EXPIRES: current_plan() ignores a gumroad row once current_period_end has passed.
-- Everything here is written only by the server with the service role key; app users cannot read or write
-- pass_redemptions (row-level security on, no policies). Safe to run more than once.

create table if not exists public.pass_redemptions (
  key_hash text primary key,                       -- sha256 of the normalized license key
  user_id uuid not null references auth.users (id) on delete cascade,
  license_key text not null,                       -- kept so the server can re-check refunds; never exposed to users
  redeemed_at timestamptz not null default now(),
  verified_at timestamptz not null default now(),  -- last successful check with Gumroad
  expires_at timestamptz not null,
  revoked_at timestamptz                           -- set when Gumroad reports a refund, dispute or chargeback
);
create index if not exists pass_redemptions_user_idx on public.pass_redemptions (user_id);
alter table public.pass_redemptions enable row level security;
revoke all on table public.pass_redemptions from anon;
revoke all on table public.pass_redemptions from authenticated;

-- The signed-in user's plan: best plan among entitled subscriptions, ignoring expired Gumroad passes.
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
        and s.status in ('active', 'trialing', 'past_due')
        and (s.provider <> 'gumroad' or s.current_period_end > now())),
    'free');
$$;
revoke all on function public.current_plan() from public;
revoke all on function public.current_plan() from anon;
grant execute on function public.current_plan() to authenticated;

-- Atomically redeem a key for a user. Returns 'ok', 'already-yours', 'taken' (another account has it),
-- 'has-active' (this account already has a live pass) or 'revoked'.
create or replace function public.claim_founder_pass(p_user uuid, p_key_hash text, p_license_key text, p_expires timestamptz)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_revoked timestamptz;
begin
  select user_id, revoked_at into v_owner, v_revoked from public.pass_redemptions where key_hash = p_key_hash;
  if found then
    if v_owner <> p_user then return 'taken'; end if;
    if v_revoked is not null then return 'revoked'; end if;
    return 'already-yours';
  end if;
  if exists (select 1 from public.pass_redemptions where user_id = p_user and revoked_at is null and expires_at > now()) then
    return 'has-active';
  end if;
  begin
    insert into public.pass_redemptions (key_hash, user_id, license_key, expires_at) values (p_key_hash, p_user, p_license_key, p_expires);
  exception when unique_violation then
    return 'taken';
  end;
  insert into public.subscriptions (user_id, plan, status, provider, provider_ref, current_period_end)
  values (p_user, 'plus', 'active', 'gumroad', 'gumroad:' || p_key_hash, p_expires)
  on conflict (provider, provider_ref) do update set status = 'active', plan = 'plus', current_period_end = excluded.current_period_end;
  return 'ok';
end;
$$;
revoke all on function public.claim_founder_pass(uuid, text, text, timestamptz) from public;
revoke all on function public.claim_founder_pass(uuid, text, text, timestamptz) from anon;
revoke all on function public.claim_founder_pass(uuid, text, text, timestamptz) from authenticated;

-- Refund, dispute or chargeback: end the entitlement immediately.
create or replace function public.revoke_founder_pass(p_key_hash text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.pass_redemptions set revoked_at = coalesce(revoked_at, now()) where key_hash = p_key_hash;
  update public.subscriptions set status = 'canceled' where provider = 'gumroad' and provider_ref = 'gumroad:' || p_key_hash;
$$;
revoke all on function public.revoke_founder_pass(text) from public;
revoke all on function public.revoke_founder_pass(text) from anon;
revoke all on function public.revoke_founder_pass(text) from authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant usage on schema public to service_role';
    execute 'grant select, insert, update, delete on public.pass_redemptions to service_role';
    execute 'grant select, insert, update on public.subscriptions to service_role';
    execute 'grant execute on function public.claim_founder_pass(uuid, text, text, timestamptz) to service_role';
    execute 'grant execute on function public.revoke_founder_pass(text) to service_role';
  end if;
end $$;
