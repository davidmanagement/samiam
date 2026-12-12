export interface AppUser {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
  /** Personal daily message limit chosen in Settings (null = use the app default). */
  dailyMessageCap: number | null;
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

export type ChatSpeaker = "user" | "assistant";

export interface Conversation {
  id: string;
  characterId: string;
  title: string | null;
  /** Rolling summary of older turns that no longer fit the context budget. */
  summary: string | null;
  /** How many of the oldest messages the summary already covers. */
  summarizedCount: number;
  createdAt: string;
  lastMessageAt: string | null;
}

export interface ConversationListItem extends Conversation {
  characterName: string;
  characterAppearance: CharacterAppearance;
}

export interface ChatMessageRecord {
  id: string;
  conversationId: string;
  role: ChatSpeaker;
  content: string;
  createdAt: string;
}

export interface NewChatMessage {
  role: ChatSpeaker;
  content: string;
  inputTokens?: number;
  outputTokens?: number;
  costMicros?: number;
}

export type MemoryItemKind = "fact" | "preference" | "event" | "summary";

export interface MemoryItem {
  id: string;
  characterId: string;
  conversationId: string | null;
  kind: MemoryItemKind;
  /** Stable slot such as "name" or "location"; a new value replaces the old one. */
  key: string | null;
  content: string;
  importance: number;
  createdAt: string;
}

export interface NewMemoryItem {
  characterId: string;
  conversationId: string | null;
  kind: MemoryItemKind;
  key: string | null;
  content: string;
  importance: number;
}

export type UsageKind = "chat" | "memory";

export interface UsageRecordInput {
  kind: UsageKind;
  conversationId: string;
  messageId: string | null;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
}
