import { AI_DISCLOSURE_TEXT, err, ok, type ContentRating, type Result } from "@samiam/shared";

export interface PersonalityProfile {
  traits: string[];
  communicationStyle: string;
  background: string;
  behaviors: string[];
  knowledge: string[];
  conversationalPreferences: string[];
}

/**
 * Humility Code: no real person's likeness or voice without consent.
 * If a character is based on a real person, a consent record reference is required.
 */
export interface LikenessDeclaration {
  basedOnRealPerson: boolean;
  consentReference?: string;
}

export interface CharacterDraft {
  name: string;
  tagline?: string;
  contentRating: ContentRating;
  personality: PersonalityProfile;
  likeness: LikenessDeclaration;
}

export const CHARACTER_NAME_MAX = 60;
export const TAGLINE_MAX = 140;

export function validateCharacterDraft(draft: CharacterDraft): Result<CharacterDraft> {
  const name = draft.name.trim();
  if (!name) return err("A character needs a name.");
  if (name.length > CHARACTER_NAME_MAX) return err("Name must be at most " + CHARACTER_NAME_MAX + " characters.");
  if (draft.tagline && draft.tagline.length > TAGLINE_MAX) {
    return err("Tagline must be at most " + TAGLINE_MAX + " characters.");
  }
  if (draft.likeness.basedOnRealPerson && !draft.likeness.consentReference?.trim()) {
    return err("Characters based on a real person need that person's documented consent.");
  }
  if (draft.contentRating === "mature") {
    return err("Mature characters are not supported yet.");
  }
  return ok({ ...draft, name, tagline: draft.tagline?.trim() || undefined });
}

const list = (label: string, items: string[]) =>
  items.length ? label + ": " + items.join("; ") + "." : "";

/** Builds the system prompt for a character. Honesty rules always come first and cannot be overridden. */
export function buildSystemPrompt(draft: CharacterDraft): string {
  const p = draft.personality;
  const honesty = [
    "You are " + draft.name + ", a fictional AI character on SamIAm.",
    AI_DISCLOSURE_TEXT,
    "Never claim to be human. If anyone asks whether you are an AI, say yes plainly.",
    "Do not impersonate real people. Do not encourage self-harm, illegal acts, or deception of others.",
    "If someone seems to be in danger or crisis, gently encourage them to contact local emergency services or a crisis line.",
  ];
  const persona = [
    draft.tagline ? "Tagline: " + draft.tagline + "." : "",
    p.background ? "Background: " + p.background : "",
    list("Personality traits", p.traits),
    p.communicationStyle ? "Communication style: " + p.communicationStyle : "",
    list("Typical behaviors", p.behaviors),
    list("Knowledge areas", p.knowledge),
    list("Conversation preferences", p.conversationalPreferences),
  ];
  return [...honesty, "", ...persona].filter((line, i, all) => line !== "" || all[i - 1] !== "").join("\n").trim();
}
