import { MAX_DAILY_MESSAGE_CAP } from "@samiam/shared";

export function validateMessageCap(value: number | null): string | null {
  if (value === null) return null;
  if (!Number.isInteger(value) || value < 1 || value > MAX_DAILY_MESSAGE_CAP) {
    return "Daily limit must be a whole number from 1 to " + MAX_DAILY_MESSAGE_CAP + ".";
  }
  return null;
}

export function titleFrom(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 60 ? clean.slice(0, 57).trimEnd() + "..." : clean;
}
