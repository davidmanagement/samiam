import { DISPLAY_NAME_MAX, PASSWORD_MAX, PASSWORD_MIN } from "./constants";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && EMAIL_RE.test(email);
}

/** Returns an error message, or null when the password is acceptable. */
export function validatePassword(password: string): string | null {
  if (password.length < PASSWORD_MIN) return "Password must be at least " + PASSWORD_MIN + " characters.";
  if (password.length > PASSWORD_MAX) return "Password must be at most " + PASSWORD_MAX + " characters.";
  return null;
}

/** Returns an error message, or null when the display name is acceptable. */
export function validateDisplayName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "Please enter a display name.";
  if (trimmed.length > DISPLAY_NAME_MAX) return "Display name must be at most " + DISPLAY_NAME_MAX + " characters.";
  return null;
}
