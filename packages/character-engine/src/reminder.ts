/**
 * "You're talking to an AI" reminders (D-052).
 * New York's AI companion law (General Business Law section 1702) requires a clear notification at the start of an
 * interaction (needing no more than once a day) and at least every three hours during a continuing interaction.
 * California's SB 243 (Business and Professions Code section 22602) sets the same every-three-hours rule for users the
 * operator knows to be minors. SamIAm is 18+ only, but we apply the shorter interval to everyone.
 */
export const AI_REMINDER_INTERVAL_MS = 170 * 60 * 1000; // 2 h 50 min: always inside the 3-hour limit
export const AI_REMINDER_TEXT = "Reminder: you're talking with an AI character, not a human. Take a break whenever you like.";

/** True when no reminder has been shown yet, or the last one is at least AI_REMINDER_INTERVAL_MS old. */
export function aiReminderDue(lastShownAtMs: number | null, nowMs: number): boolean {
  if (lastShownAtMs === null || !Number.isFinite(lastShownAtMs)) return true;
  return nowMs - lastShownAtMs >= AI_REMINDER_INTERVAL_MS;
}
