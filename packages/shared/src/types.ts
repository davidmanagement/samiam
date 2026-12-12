export interface AppUser {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export type CharacterVisibility = "private" | "unlisted" | "public";
export type ContentRating = "general" | "teen" | "mature";

export interface CharacterSummary {
  id: string;
  name: string;
  tagline: string | null;
  visibility: CharacterVisibility;
  createdAt: string;
}
