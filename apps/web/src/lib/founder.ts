/**
 * Founding Member Pass (D-042): an optional, honest pre-sale shown on /pricing ONLY when
 * NEXT_PUBLIC_FOUNDER_PASS_URL is set to an https link (a Gumroad or Payhip product page).
 * It is off by default. Set the variable only after (1) the owner approved the listing and
 * (2) pass redemption ships, so buyers can actually receive what the page promises.
 * The numbers below must match docs/launch/GUMROAD-FOUNDER-PASS.md.
 */
export const FOUNDER_PASS = {
  priceUsd: 59,
  seats: 100,
  months: 12,
  planName: "Plus",
  refundDays: 30,
  /** D-057: redemption opens by this date; if it doesn't, every buyer gets a full refund. */
  redemptionBy: "January 31, 2027",
} as const;

/** The validated pass link, or null when the pass is off or the value isn't a plain https URL. */
export function founderPassUrl(env: Record<string, string | undefined>): string | null {
  const raw = (env.NEXT_PUBLIC_FOUNDER_PASS_URL ?? "").trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}
