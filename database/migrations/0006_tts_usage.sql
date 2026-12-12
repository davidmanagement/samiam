-- 0006: per-user daily text-to-speech character cap (D-032).
-- Records each ElevenLabs read-aloud as a usage_transactions row (kind 'voice', cost_micros 0, metadata.chars).
-- cost_micros stays 0 because voice uses the founder's existing ElevenLabs plan credits, not the $10 AI budget.
-- The check and the insert happen under a per-user lock, so simultaneous requests can't slip past the cap.
-- If this migration hasn't been run, the app still speaks with ElevenLabs but enforces the cap in server memory only.

create or replace function public.reserve_tts_chars(p_chars integer, p_cap integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_start timestamptz;
  v_used bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_chars is null or p_chars < 1 or p_chars > 600 then
    raise exception 'invalid_chars' using errcode = '22023';
  end if;
  if p_cap is null or p_cap < 0 or p_cap > 1000000 then
    raise exception 'invalid_cap' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('samiam_tts:' || v_uid::text, 0));

  -- Calendar day in UTC, like the daily message cap.
  v_start := (date_trunc('day', now() at time zone 'utc') at time zone 'utc');

  select coalesce(sum(
    case when u.metadata->>'chars' ~ '^[0-9]{1,9}$' then (u.metadata->>'chars')::bigint else 0 end
  ), 0)
  into v_used
  from public.usage_transactions u
  where u.user_id = v_uid
    and u.kind = 'voice'
    and u.created_at >= v_start;

  if v_used + p_chars > p_cap then
    return -1;
  end if;

  insert into public.usage_transactions (user_id, kind, credits_delta, cost_micros, metadata)
  values (v_uid, 'voice', 0, 0, jsonb_build_object('provider', 'elevenlabs', 'model', 'eleven_flash_v2_5', 'chars', p_chars));

  return (v_used + p_chars)::integer;
end;
$$;

revoke all on function public.reserve_tts_chars(integer, integer) from public;
revoke all on function public.reserve_tts_chars(integer, integer) from anon;
grant execute on function public.reserve_tts_chars(integer, integer) to authenticated;
