import { deriveTraits } from "@samiam/character-engine";
import { BROWSER_VOICE_PROVIDER_ID, DEFAULT_VOICE_PRESET_ID, getVoicePreset } from "@samiam/voice-engine";
import { DEFAULT_AVATAR } from "@samiam/avatar-engine";
import type { Backdrop, Character, CharacterInput, CharacterSummary, CharacterVisibility } from "@samiam/shared";

/** The JSON document sent to the public.save_character() SQL function. */
export interface SavePayload {
  name: string;
  tagline: string;
  personality: {
    traits: string[];
    background_story: string;
    preset: string | null;
    sliders: Record<string, number>;
    tone: string;
    formality: string;
    boundaries: string;
    avoid_topics: string[];
  };
  appearance: { avatar_provider: string; avatar_ref: string; attributes: { palette_id: string; backdrop: string } };
  voice: { provider: string; voice_ref: string; settings: { pitch: number; rate: number } };
}

export function toSavePayload(input: CharacterInput): SavePayload {
  const voice = getVoicePreset(input.voice.presetId);
  return {
    name: input.name,
    tagline: input.tagline,
    personality: {
      traits: deriveTraits(input.personality.sliders),
      background_story: input.background,
      preset: input.personality.presetId,
      sliders: input.personality.sliders,
      tone: input.behavior.tone,
      formality: input.behavior.formality,
      boundaries: input.behavior.boundaries,
      avoid_topics: input.behavior.avoidTopics,
    },
    appearance: {
      avatar_provider: "preset",
      avatar_ref: input.appearance.presetId,
      attributes: { palette_id: input.appearance.paletteId, backdrop: input.appearance.backdrop },
    },
    voice: { provider: BROWSER_VOICE_PROVIDER_ID, voice_ref: voice.id, settings: { pitch: voice.pitch, rate: voice.rate } },
  };
}

type Maybe<T> = T | T[] | null | undefined;

/** PostgREST returns one-to-one embeds as an object, but older shapes may be arrays; accept both. */
const one = <T>(v: Maybe<T>): T | undefined => (Array.isArray(v) ? v[0] : (v ?? undefined));

export interface AppearanceRow {
  avatar_ref: string | null;
  attributes: { palette_id?: string; backdrop?: string } | null;
}

export interface CharacterRow {
  id: string;
  name: string;
  tagline: string | null;
  visibility: CharacterVisibility;
  created_at: string;
  updated_at: string;
  character_personalities?: Maybe<{
    preset: string | null;
    sliders: Record<string, number> | null;
    background_story: string | null;
    tone: string | null;
    formality: string | null;
    boundaries: string | null;
    avoid_topics: string[] | null;
  }>;
  character_appearances?: Maybe<AppearanceRow>;
  voice_configs?: Maybe<{ voice_ref: string | null }>;
}

export function appearanceFromRow(row: Maybe<AppearanceRow>): CharacterSummary["appearance"] {
  const a = one(row);
  return {
    presetId: a?.avatar_ref ?? DEFAULT_AVATAR.presetId,
    paletteId: a?.attributes?.palette_id ?? DEFAULT_AVATAR.paletteId,
    backdrop: (a?.attributes?.backdrop ?? DEFAULT_AVATAR.backdrop) as Backdrop,
  };
}

export function summaryFromRow(row: CharacterRow): CharacterSummary {
  return {
    id: row.id,
    name: row.name,
    tagline: row.tagline,
    visibility: row.visibility,
    createdAt: row.created_at,
    appearance: appearanceFromRow(row.character_appearances),
  };
}

export function characterFromRow(row: CharacterRow): Character {
  const p = one(row.character_personalities);
  const v = one(row.voice_configs);
  return {
    id: row.id,
    visibility: row.visibility,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    name: row.name,
    tagline: row.tagline ?? "",
    appearance: appearanceFromRow(row.character_appearances),
    voice: { presetId: v?.voice_ref ?? DEFAULT_VOICE_PRESET_ID },
    personality: { presetId: p?.preset ?? null, sliders: p?.sliders ?? {} },
    background: p?.background_story ?? "",
    behavior: {
      tone: p?.tone ?? "friendly",
      formality: p?.formality ?? "balanced",
      boundaries: p?.boundaries ?? "",
      avoidTopics: p?.avoid_topics ?? [],
    },
    // The schema guarantees stored characters are fictional (based_on_real_person is always false).
    fictionalConfirmed: true,
  };
}
