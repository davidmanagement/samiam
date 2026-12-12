-- Phase 2: character creation wizard
-- Adds wizard fields to character_personalities and an atomic save function.
-- The function runs as the caller (security invoker), so row-level security still applies.

alter table public.character_personalities
  add column preset text,
  add column sliders jsonb not null default '{}'::jsonb,
  add column tone text,
  add column formality text check (formality in ('casual', 'balanced', 'formal')),
  add column boundaries text check (char_length(boundaries) <= 500),
  add column avoid_topics text[] not null default '{}',
  add constraint background_story_length check (char_length(background_story) <= 2000),
  add constraint avoid_topics_count check (cardinality(avoid_topics) <= 10);

alter table public.character_appearances
  add constraint appearance_attributes_is_object check (jsonb_typeof(attributes) = 'object');

-- Creates (p_id is null) or updates a character with its personality, appearance and voice in one transaction.
create or replace function public.save_character(p_id uuid, p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_id is null then
    if (select count(*) from public.characters where owner_id = v_uid) >= 20 then
      raise exception 'character_limit_reached' using errcode = 'P0001';
    end if;
    insert into public.characters (owner_id, name, tagline, visibility, status, content_rating, based_on_real_person)
    values (v_uid, p ->> 'name', nullif(p ->> 'tagline', ''), 'private', 'active', 'general', false)
    returning id into v_id;
  else
    update public.characters
       set name = p ->> 'name', tagline = nullif(p ->> 'tagline', '')
     where id = p_id and owner_id = v_uid
    returning id into v_id;
    if v_id is null then
      raise exception 'character_not_found' using errcode = 'P0002';
    end if;
  end if;

  insert into public.character_personalities
    (character_id, traits, background_story, preset, sliders, tone, formality, boundaries, avoid_topics)
  values (
    v_id,
    coalesce(array(select jsonb_array_elements_text(p -> 'personality' -> 'traits')), '{}'),
    p -> 'personality' ->> 'background_story',
    p -> 'personality' ->> 'preset',
    coalesce(p -> 'personality' -> 'sliders', '{}'::jsonb),
    p -> 'personality' ->> 'tone',
    p -> 'personality' ->> 'formality',
    nullif(p -> 'personality' ->> 'boundaries', ''),
    coalesce(array(select jsonb_array_elements_text(p -> 'personality' -> 'avoid_topics')), '{}')
  )
  on conflict (character_id) do update set
    traits = excluded.traits,
    background_story = excluded.background_story,
    preset = excluded.preset,
    sliders = excluded.sliders,
    tone = excluded.tone,
    formality = excluded.formality,
    boundaries = excluded.boundaries,
    avoid_topics = excluded.avoid_topics;

  insert into public.character_appearances (character_id, avatar_provider, avatar_ref, attributes)
  values (
    v_id,
    p -> 'appearance' ->> 'avatar_provider',
    p -> 'appearance' ->> 'avatar_ref',
    coalesce(p -> 'appearance' -> 'attributes', '{}'::jsonb)
  )
  on conflict (character_id) do update set
    avatar_provider = excluded.avatar_provider,
    avatar_ref = excluded.avatar_ref,
    attributes = excluded.attributes;

  insert into public.voice_configs (character_id, provider, voice_ref, settings, is_cloned)
  values (
    v_id,
    p -> 'voice' ->> 'provider',
    p -> 'voice' ->> 'voice_ref',
    coalesce(p -> 'voice' -> 'settings', '{}'::jsonb),
    false
  )
  on conflict (character_id) do update set
    provider = excluded.provider,
    voice_ref = excluded.voice_ref,
    settings = excluded.settings,
    is_cloned = false,
    consent_ref = null;

  return v_id;
end;
$$;

revoke all on function public.save_character(uuid, jsonb) from public;
grant execute on function public.save_character(uuid, jsonb) to authenticated;
