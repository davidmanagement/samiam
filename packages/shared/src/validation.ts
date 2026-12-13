import { DISPLAY_NAME_MAX } from "./constants";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && EMAIL_RE.test(email);
}

/** Returns an error message, or null when the display name is acceptable. */
export function validateDisplayName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "Please enter a display name.";
  if (trimmed.length > DISPLAY_NAME_MAX) return "Display name must be at most " + DISPLAY_NAME_MAX + " characters.";
  return null;
}
