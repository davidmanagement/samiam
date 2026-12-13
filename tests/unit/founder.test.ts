import { describe, expect, it } from "vitest";
import { FOUNDER_PASS, founderPassUrl } from "../../apps/web/src/lib/founder";
import { PLANS } from "../../packages/payments/src/plans";

describe("founder pass (D-042)", () => {
  it("is off unless a plain https URL is set", () => {
    expect(founderPassUrl({})).toBeNull();
    expect(founderPassUrl({ NEXT_PUBLIC_FOUNDER_PASS_URL: "" })).toBeNull();
    expect(founderPassUrl({ NEXT_PUBLIC_FOUNDER_PASS_URL: "http://example.com/l/x" })).toBeNull();
    expect(founderPassUrl({ NEXT_PUBLIC_FOUNDER_PASS_URL: "javascript:alert(1)" })).toBeNull();
    expect(founderPassUrl({ NEXT_PUBLIC_FOUNDER_PASS_URL: "https://user:pw@example.com/x" })).toBeNull();
    expect(founderPassUrl({ NEXT_PUBLIC_FOUNDER_PASS_URL: "not a url" })).toBeNull();
  });
  it("accepts an https product link", () => {
    expect(founderPassUrl({ NEXT_PUBLIC_FOUNDER_PASS_URL: " https://davidmanagement.gumroad.com/l/samiam-founder " })).toBe("https://davidmanagement.gumroad.com/l/samiam-founder");
  });
  it("never sells the pass below the worst-case cost of delivering it", () => {
    const plus = PLANS[FOUNDER_PASS.planName.toLowerCase() as "plus"];
    const worstCostPerMonth = plus.limits.monthlyAiBudgetUsd + (plus.limits.voiceCharsPerDay * 30 * 0.04) / 1000;
    const gumroadNet = FOUNDER_PASS.priceUsd * 0.9 - 0.5;
    expect(gumroadNet).toBeGreaterThan(worstCostPerMonth * FOUNDER_PASS.months);
  });
});
