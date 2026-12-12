import { isAvatarPalette, isAvatarPreset, isBackdrop, DEFAULT_AVATAR } from "@samiam/avatar-engine";
import type { Character, CharacterInput } from "@samiam/shared";
import { DEFAULT_VOICE_PRESET_ID, isVoicePreset } from "@samiam/voice-engine";
import { FIELD_LIMITS, FORMALITIES, PERSONALITY_PRESETS, SLIDERS, TONES } from "./catalog";
import { checkText } from "./safety";

export type StepId = "name" | "appearance" | "voice" | "personality" | "story" | "behavior" | "review";

export interface StepDef {
  id: StepId;
  label: string;
  title: string;
  hint: string;
}

export const STEPS: readonly StepDef[] = [
  { id: "name", label: "Name", title: "Who are you creating?", hint: "Give your character a name and a one-line description. Pick a fictional name." },
  { id: "appearance", label: "Look", title: "Choose a look", hint: "Pick an illustrated style, then make it yours with colors." },
  { id: "voice", label: "Voice", title: "Choose a voice", hint: "Tap Preview to hear each one. These are synthetic voices, never a real person's." },
  { id: "personality", label: "Personality", title: "Shape their personality", hint: "Start from a preset, then fine-tune with the sliders." },
  { id: "story", label: "Story", title: "Write their background", hint: "Where do they come from? What do they care about? A few sentences is plenty." },
  { id: "behavior", label: "Behavior", title: "How should they behave?", hint: "Set their tone and what they should never do or talk about." },
  { id: "review", label: "Review", title: "Review and save", hint: "Check everything, then save your character." },
];

export interface ValidationIssue {
  step: StepId;
  field: string;
  message: string;
}

export function defaultCharacterInput(): CharacterInput {
  const base = PERSONALITY_PRESETS[0];
  return {
    name: "",
    tagline: "",
    appearance: { ...DEFAULT_AVATAR },
    voice: { presetId: DEFAULT_VOICE_PRESET_ID },
    personality: { presetId: base.id, sliders: { ...base.sliders } },
    background: "",
    behavior: { tone: base.tone, formality: base.formality, boundaries: "", avoidTopics: [] },
    fictionalConfirmed: false,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, cap: number) => (typeof v === "string" ? v.slice(0, cap) : "");

/** Coerces untrusted JSON (from a browser) into a CharacterInput. Never throws. Validation happens separately. */
export function normalizeCharacterInput(raw: unknown): CharacterInput {
  const base = defaultCharacterInput();
  const r = isRecord(raw) ? raw : {};
  const appearance = isRecord(r.appearance) ? r.appearance : {};
  const voice = isRecord(r.voice) ? r.voice : {};
  const personality = isRecord(r.personality) ? r.personality : {};
  const behavior = isRecord(r.behavior) ? r.behavior : {};
  const rawSliders = isRecord(personality.sliders) ? personality.sliders : {};

  const sliders: Record<string, number> = {};
  for (const s of SLIDERS) {
    const v = rawSliders[s.key];
    sliders[s.key] = typeof v === "number" && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : 50;
  }

  const topics: string[] = [];
  if (Array.isArray(behavior.avoidTopics)) {
    for (const t of behavior.avoidTopics.slice(0, FIELD_LIMITS.avoidTopics * 2)) {
      const topic = str(t, FIELD_LIMITS.avoidTopic * 2).trim();
      if (topic && !topics.some((x) => x.toLowerCase() === topic.toLowerCase())) topics.push(topic);
    }
  }

  return {
    name: str(r.name, FIELD_LIMITS.name * 2).trim(),
    tagline: str(r.tagline, FIELD_LIMITS.tagline * 2).trim(),
    appearance: {
      presetId: str(appearance.presetId, 40) || base.appearance.presetId,
      paletteId: str(appearance.paletteId, 40) || base.appearance.paletteId,
      backdrop: (str(appearance.backdrop, 10) || base.appearance.backdrop) as CharacterInput["appearance"]["backdrop"],
    },
    voice: { presetId: str(voice.presetId, 60) || base.voice.presetId },
    personality: {
      presetId: typeof personality.presetId === "string" && personality.presetId ? personality.presetId.slice(0, 40) : null,
      sliders,
    },
    background: str(r.background, FIELD_LIMITS.background * 2).trim(),
    behavior: {
      tone: str(behavior.tone, 30) || base.behavior.tone,
      formality: str(behavior.formality, 30) || base.behavior.formality,
      boundaries: str(behavior.boundaries, FIELD_LIMITS.boundaries * 2).trim(),
      avoidTopics: topics,
    },
    fictionalConfirmed: r.fictionalConfirmed === true,
  };
}

/** Traits shown on cards and stored with the character, derived from the sliders. */
export function deriveTraits(sliders: Record<string, number>): string[] {
  const traits: string[] = [];
  for (const s of SLIDERS) {
    const v = sliders[s.key] ?? 50;
    if (v <= 30) traits.push(s.low);
    else if (v >= 70) traits.push(s.high);
  }
  return traits.length ? traits : ["Balanced"];
}

export function applyPersonalityPreset(input: CharacterInput, presetId: string): CharacterInput {
  const preset = PERSONALITY_PRESETS.find((p) => p.id === presetId);
  if (!preset) return input;
  return {
    ...input,
    personality: { presetId: preset.id, sliders: { ...preset.sliders } },
    behavior: { ...input.behavior, tone: preset.tone, formality: preset.formality },
  };
}

const issue = (step: StepId, field: string, message: string): ValidationIssue => ({ step, field, message });

function checkSteps(input: CharacterInput): Record<StepId, ValidationIssue[]> {
  const out: Record<StepId, ValidationIssue[]> = { name: [], appearance: [], voice: [], personality: [], story: [], behavior: [], review: [] };

  const name = input.name.trim();
  if (!name) out.name.push(issue("name", "name", "Please give your character a name."));
  else if (name.length > FIELD_LIMITS.name) out.name.push(issue("name", "name", "Names can be up to " + FIELD_LIMITS.name + " characters."));
  else {
    const s = checkText(name);
    if (s) out.name.push(issue("name", "name", s.message));
  }
  if (input.tagline.length > FIELD_LIMITS.tagline) out.name.push(issue("name", "tagline", "The tagline can be up to " + FIELD_LIMITS.tagline + " characters."));
  else {
    const s = checkText(input.tagline);
    if (s) out.name.push(issue("name", "tagline", s.message));
  }

  const a = input.appearance;
  if (!isAvatarPreset(a.presetId) || !isAvatarPalette(a.paletteId) || !isBackdrop(a.backdrop)) {
    out.appearance.push(issue("appearance", "appearance", "Please choose one of the available looks."));
  }

  if (!isVoicePreset(input.voice.presetId)) out.voice.push(issue("voice", "voice", "Please choose one of the available voices."));

  const p = input.personality;
  if (p.presetId !== null && !PERSONALITY_PRESETS.some((x) => x.id === p.presetId)) {
    out.personality.push(issue("personality", "personality", "Please choose one of the available presets, or adjust the sliders."));
  }
  for (const s of SLIDERS) {
    const v = p.sliders[s.key];
    if (!Number.isInteger(v) || v < 0 || v > 100) out.personality.push(issue("personality", s.key, s.label + " must be between 0 and 100."));
  }

  const bg = input.background.trim();
  if (bg.length < FIELD_LIMITS.backgroundMin) {
    out.story.push(issue("story", "background", "Tell us a little more: write at least " + FIELD_LIMITS.backgroundMin + " characters about who they are."));
  } else if (bg.length > FIELD_LIMITS.background) {
    out.story.push(issue("story", "background", "The background can be up to " + FIELD_LIMITS.background + " characters."));
  } else {
    const s = checkText(bg);
    if (s) out.story.push(issue("story", "background", s.message));
  }

  const b = input.behavior;
  if (!TONES.some((t) => t.id === b.tone)) out.behavior.push(issue("behavior", "tone", "Please choose a tone."));
  if (!FORMALITIES.some((f) => f.id === b.formality)) out.behavior.push(issue("behavior", "formality", "Please choose how formal they should be."));
  if (b.boundaries.length > FIELD_LIMITS.boundaries) {
    out.behavior.push(issue("behavior", "boundaries", "Boundaries can be up to " + FIELD_LIMITS.boundaries + " characters."));
  } else {
    const s = checkText(b.boundaries, "restrictive");
    if (s) out.behavior.push(issue("behavior", "boundaries", s.message));
  }
  if (b.avoidTopics.length > FIELD_LIMITS.avoidTopics) {
    out.behavior.push(issue("behavior", "avoidTopics", "You can list up to " + FIELD_LIMITS.avoidTopics + " topics to avoid."));
  }
  for (const t of b.avoidTopics) {
    if (t.length > FIELD_LIMITS.avoidTopic) {
      out.behavior.push(issue("behavior", "avoidTopics", "Each topic can be up to " + FIELD_LIMITS.avoidTopic + " characters."));
      break;
    }
    const s = checkText(t, "restrictive");
    if (s) {
      out.behavior.push(issue("behavior", "avoidTopics", s.message));
      break;
    }
  }

  if (!input.fictionalConfirmed) {
    out.review.push(issue("review", "fictionalConfirmed", "Please confirm this is a fictional character, not based on a real person."));
  }
  return out;
}

export function validateStep(input: CharacterInput, step: StepId): ValidationIssue[] {
  return checkSteps(input)[step];
}

export type ValidationResult = { ok: true; value: CharacterInput } | { ok: false; issues: ValidationIssue[] };

export function validateCharacterInput(input: CharacterInput): ValidationResult {
  const all = checkSteps(input);
  const issues = STEPS.flatMap((s) => all[s.id]);
  return issues.length ? { ok: false, issues } : { ok: true, value: input };
}

/** Strips storage fields from a saved character so it can be edited in the wizard. */
export function toCharacterInput(c: Character): CharacterInput {
  return {
    name: c.name,
    tagline: c.tagline,
    appearance: { ...c.appearance },
    voice: { ...c.voice },
    personality: { presetId: c.personality.presetId, sliders: { ...c.personality.sliders } },
    background: c.background,
    behavior: { ...c.behavior, avoidTopics: [...c.behavior.avoidTopics] },
    fictionalConfirmed: true,
  };
}
