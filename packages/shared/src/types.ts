export interface AppUser {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export type CharacterVisibility = "private" | "unlisted" | "public";
export type ContentRating = "general" | "teen" | "mature";
export type Backdrop = "soft" | "vivid" | "dark";

export interface CharacterAppearance {
  presetId: string;
  paletteId: string;
  backdrop: Backdrop;
}

/** Everything the creation wizard collects. Validated by @samiam/character-engine. */
export interface CharacterInput {
  name: string;
  /** Empty string means "no tagline". */
  tagline: string;
  appearance: CharacterAppearance;
  voice: { presetId: string };
  personality: {
    /** null = custom (sliders were adjusted by hand). */
    presetId: string | null;
    sliders: Record<string, number>;
  };
  background: string;
  behavior: {
    tone: string;
    formality: string;
    boundaries: string;
    avoidTopics: string[];
  };
  /** The creator confirmed the character is fictional (no real person's likeness or voice). Not stored; the schema enforces it. */
  fictionalConfirmed: boolean;
}

export interface Character extends CharacterInput {
  id: string;
  visibility: CharacterVisibility;
  createdAt: string;
  updatedAt: string;
}

export interface CharacterSummary {
  id: string;
  name: string;
  tagline: string | null;
  visibility: CharacterVisibility;
  createdAt: string;
  appearance: CharacterAppearance;
}
