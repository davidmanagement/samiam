export const PRODUCT_NAME = "SamIAm";

/** Short label shown on every character, everywhere. Required by the Humility Code. */
export const AI_DISCLOSURE_LABEL = "AI character";

/** Longer disclosure shown at the start of every conversation. */
export const AI_DISCLOSURE_TEXT =
  "You are talking with an AI character. It is not a real person, and it can be wrong.";

/** Minimum age for an account during the MVP. Raise or add age-gated tiers only after legal review. */
export const MINIMUM_AGE = 18;

export const DISPLAY_NAME_MAX = 60;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/** Free-tier guard rail: keeps storage and (later) AI costs bounded. */
export const MAX_CHARACTERS_PER_USER = 20;
