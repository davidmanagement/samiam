export const PRODUCT_NAME = "SamIAm";

/** Short label shown on every character, everywhere. Required by the Humility Code. */
export const AI_DISCLOSURE_LABEL = "AI character";

/** Longer disclosure shown at the start of every conversation. */
export const AI_DISCLOSURE_TEXT =
  "You are talking with an AI character. It is not a real person, and it can be wrong.";

/** Minimum age for an account during the MVP. Raise or add age-gated tiers only after legal review. */
export const MINIMUM_AGE = 18;

export const DISPLAY_NAME_MAX = 60;
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

/** Free-tier guard rail: keeps storage and (later) AI costs bounded. */
export const MAX_CHARACTERS_PER_USER = 20;

export const MAX_CHAT_MESSAGE = 2000;
export const DEFAULT_DAILY_MESSAGE_CAP = 50;
export const MAX_DAILY_MESSAGE_CAP = 1000;
export const MAX_MEMORIES_PER_CHARACTER = 50;
export const MEMORY_CONTENT_MAX = 300;
