import { AI_REMINDER_INTERVAL_MS, aiReminderDue } from "@samiam/character-engine";
import { describe, expect, it } from "vitest";

describe("AI reminder interval (NY GBL 1702, CA B&P 22602: at least every three hours)", () => {
  it("stays strictly inside three hours", () => {
    expect(AI_REMINDER_INTERVAL_MS).toBeLessThan(3 * 60 * 60 * 1000);
    expect(AI_REMINDER_INTERVAL_MS).toBeGreaterThan(2 * 60 * 60 * 1000);
  });
  it("is due at the start and once the interval has passed, not before", () => {
    const t0 = 1_800_000_000_000;
    expect(aiReminderDue(null, t0)).toBe(true);
    expect(aiReminderDue(t0, t0 + 60_000)).toBe(false);
    expect(aiReminderDue(t0, t0 + AI_REMINDER_INTERVAL_MS - 1)).toBe(false);
    expect(aiReminderDue(t0, t0 + AI_REMINDER_INTERVAL_MS)).toBe(true);
    expect(aiReminderDue(Number.NaN, t0)).toBe(true);
  });
});
