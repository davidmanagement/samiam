-- Phase 3: AI chat, memory and usage tracking.
-- Run after 0001 and 0002.

alter table public.conversations
  add column summary text check (char_length(summary) <= 2000),
  add column summarized_count integer not null default 0 check (summarized_count >= 0),
  add constraint conversation_title_length check (char_length(title) <= 80);

alter table public.messages
  add constraint message_content_length check (char_length(content) <= 8000);

alter table public.memory_records
  add column key text check (key ~ '^[a-z0-9-]{1,40}$'),
  add constraint memory_content_length check (char_length(content) <= 500);

-- One value per memory slot (for example the user's name) per character.
create unique index memory_records_key_idx on public.memory_records (user_id, character_id, key) where key is not null;

-- Personal daily message limit (null = app default). The server also enforces a global cap.
alter table public.profiles
  add column daily_message_cap integer check (daily_message_cap between 1 and 1000);

create index usage_transactions_kind_idx on public.usage_transactions (user_id, kind, created_at desc);

-- usage_transactions has no insert policy, so writes go through this function.
-- It only records zero-credit usage for the caller's own conversation.
create or replace function public.record_chat_usage(p_conversation_id uuid, p_kind public.usage_kind, p_cost_micros bigint, p_metadata jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_kind not in ('chat', 'memory') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if p_cost_micros is null or p_cost_micros < 0 or p_cost_micros > 10000000 then
    raise exception 'invalid_cost' using errcode = '22023';
  end if;
  if p_metadata is not null and (jsonb_typeof(p_metadata) <> 'object' or length(p_metadata::text) > 2000) then
    raise exception 'invalid_metadata' using errcode = '22023';
  end if;
  if not exists (select 1 from public.conversations c where c.id = p_conversation_id and c.user_id = v_uid) then
    raise exception 'conversation_not_found' using errcode = 'P0001';
  end if;
  insert into public.usage_transactions (user_id, kind, credits_delta, cost_micros, conversation_id, metadata)
  values (v_uid, p_kind, 0, p_cost_micros, p_conversation_id, coalesce(p_metadata, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.record_chat_usage(uuid, public.usage_kind, bigint, jsonb) from public;
grant execute on function public.record_chat_usage(uuid, public.usage_kind, bigint, jsonb) to authenticated;
