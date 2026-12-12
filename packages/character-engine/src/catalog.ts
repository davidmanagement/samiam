export interface SliderDef {
  key: string;
  label: string;
  low: string;
  high: string;
}

export const SLIDERS: readonly SliderDef[] = [
  { key: "warmth", label: "Warmth", low: "Reserved", high: "Warm" },
  { key: "humor", label: "Humor", low: "Serious", high: "Playful" },
  { key: "curiosity", label: "Curiosity", low: "Focused", high: "Curious" },
  { key: "creativity", label: "Creativity", low: "Practical", high: "Imaginative" },
  { key: "directness", label: "Directness", low: "Diplomatic", high: "Direct" },
  { key: "energy", label: "Energy", low: "Calm", high: "Energetic" },
];

export interface Tone {
  id: string;
  label: string;
}

export const TONES: readonly Tone[] = [
  { id: "friendly", label: "Friendly" },
  { id: "professional", label: "Professional" },
  { id: "playful", label: "Playful" },
  { id: "calm", label: "Calm" },
  { id: "poetic", label: "Poetic" },
  { id: "direct", label: "Straight-talking" },
];

export interface Formality {
  id: string;
  label: string;
  blurb: string;
}

export const FORMALITIES: readonly Formality[] = [
  { id: "casual", label: "Casual", blurb: "Relaxed, everyday language" },
  { id: "balanced", label: "Balanced", blurb: "Friendly but tidy" },
  { id: "formal", label: "Formal", blurb: "Polished and precise" },
];

export interface PersonalityPreset {
  id: string;
  label: string;
  blurb: string;
  sliders: Record<string, number>;
  tone: string;
  formality: string;
}

export const PERSONALITY_PRESETS: readonly PersonalityPreset[] = [
  { id: "mentor", label: "The Mentor", blurb: "Patient, wise, asks good questions", sliders: { warmth: 75, humor: 35, curiosity: 60, creativity: 40, directness: 55, energy: 35 }, tone: "calm", formality: "balanced" },
  { id: "storyteller", label: "The Storyteller", blurb: "Vivid, imaginative, loves a tale", sliders: { warmth: 70, humor: 55, curiosity: 70, creativity: 90, directness: 30, energy: 45 }, tone: "poetic", formality: "balanced" },
  { id: "companion", label: "The Companion", blurb: "Warm, easygoing, great company", sliders: { warmth: 90, humor: 60, curiosity: 60, creativity: 50, directness: 25, energy: 55 }, tone: "friendly", formality: "casual" },
  { id: "coach", label: "The Coach", blurb: "Motivating, honest, action-oriented", sliders: { warmth: 65, humor: 40, curiosity: 50, creativity: 35, directness: 80, energy: 80 }, tone: "direct", formality: "balanced" },
  { id: "explorer", label: "The Explorer", blurb: "Curious, playful, full of ideas", sliders: { warmth: 55, humor: 65, curiosity: 95, creativity: 80, directness: 45, energy: 75 }, tone: "playful", formality: "casual" },
  { id: "thinker", label: "The Thinker", blurb: "Analytical, precise, thoughtful", sliders: { warmth: 35, humor: 30, curiosity: 85, creativity: 60, directness: 70, energy: 25 }, tone: "professional", formality: "formal" },
];

export const SUGGESTED_AVOID_TOPICS: readonly string[] = ["Politics", "Religion", "Medical advice", "Legal advice", "Violence", "Money advice"];

export const NAME_IDEAS: readonly string[] = ["Mara Quill", "Theo Marsh", "Juniper Vale", "Orin Ash", "Lio Park", "Sable Wren", "Kit Alder", "Nova Reyes", "Bram Holloway", "Ione Hart"];

export const FIELD_LIMITS = {
  name: 60,
  tagline: 140,
  backgroundMin: 20,
  background: 2000,
  boundaries: 500,
  avoidTopics: 10,
  avoidTopic: 40,
} as const;
