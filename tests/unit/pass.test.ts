import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { effectivePlanId, normalizeLicenseKey, passExpiry, verifyGumroadLicense, type LicenseCheck } from "@samiam/payments";
import { beforeEach, describe, expect, it } from "vitest";
import { createLocalBackend } from "../../apps/web/src/lib/server/backend/local";
import type { AuthedContext, Backend } from "../../apps/web/src/lib/server/backend/types";
import { hashKey, passProductId, recheckPass, redeemPass, resetPassLookups } from "../../apps/web/src/lib/server/pass";

const PRODUCT = "PRODUCTID123==";
const KEY = "85DB562A-C11D4B06-A2335A6B-8C079166";
const KEY2 = "11111111-22222222-33333333-44444444";

type Resp = { status: number; json(): Promise<unknown> };
const reply = (status: number, body: unknown): (() => Promise<Resp>) => async () => ({ status, json: async () => body });
const purchase = (extra: Record<string, unknown> = {}) => ({ success: true, uses: 1, purchase: { product_id: PRODUCT, sale_id: "S1", refunded: false, disputed: false, dispute_won: false, chargebacked: false, ...extra } });

describe("license key helpers", () => {
  it("normalizes pasted keys and rejects junk", () => {
    expect(normalizeLicenseKey("  85db562a-c11d4b06-a2335a6b-8c079166\n")).toBe(KEY);
    expect(normalizeLicenseKey("short")).toBeNull();
    expect(normalizeLicenseKey("has spaces and !! symbols that are long enough")).toBeNull();
    expect(normalizeLicenseKey(42)).toBeNull();
    expect(normalizeLicenseKey("A".repeat(65))).toBeNull();
  });
  it("adds twelve calendar months, clamping short months", () => {
    expect(passExpiry(new Date("2026-12-12T10:00:00Z")).toISOString()).toBe("2027-12-12T10:00:00.000Z");
    expect(passExpiry(new Date("2027-02-28T00:00:00Z")).toISOString()).toBe("2028-02-28T00:00:00.000Z");
    expect(passExpiry(new Date("2028-02-29T00:00:00Z")).toISOString()).toBe("2029-02-28T00:00:00.000Z");
  });
  it("reads the Gumroad product id from env only when it looks right", () => {
    expect(passProductId({})).toBeNull();
    expect(passProductId({ GUMROAD_FOUNDER_PRODUCT_ID: "no spaces allowed" })).toBeNull();
    expect(passProductId({ GUMROAD_FOUNDER_PRODUCT_ID: " " + PRODUCT + " " })).toBe(PRODUCT);
  });
});

describe("verifyGumroadLicense (Gumroad POST /v2/licenses/verify)", () => {
  const verify = (fn: () => Promise<Resp>, capture?: { url?: string; body?: string; method?: string }) =>
    verifyGumroadLicense({
      productId: PRODUCT,
      licenseKey: KEY,
      fetch: async (url, init) => {
        if (capture) Object.assign(capture, { url, body: init?.body, method: init?.method });
        return fn();
      },
    });

  it("sends a form POST with product_id, license_key and increment_uses_count=false", async () => {
    const seen: { url?: string; body?: string; method?: string } = {};
    expect(await verify(reply(200, purchase()), seen)).toEqual({ status: "valid", saleId: "S1" });
    expect(seen.url).toBe("https://api.gumroad.com/v2/licenses/verify");
    expect(seen.method).toBe("POST");
    const form = new URLSearchParams(seen.body);
    expect(form.get("product_id")).toBe(PRODUCT);
    expect(form.get("license_key")).toBe(KEY);
    expect(form.get("increment_uses_count")).toBe("false");
  });
  it("treats 404, success:false and a key for someone else's product as invalid", async () => {
    expect((await verify(reply(404, { success: false, message: "That license does not exist" }))).status).toBe("invalid");
    expect((await verify(reply(200, { success: false }))).status).toBe("invalid");
    expect((await verify(reply(200, purchase({ product_id: "OTHERPRODUCT" })))).status).toBe("invalid");
  });
  it("revokes refunded, charged-back and unwon-dispute purchases but not won disputes", async () => {
    expect((await verify(reply(200, purchase({ refunded: true })))).status).toBe("revoked");
    expect((await verify(reply(200, purchase({ chargebacked: true })))).status).toBe("revoked");
    expect((await verify(reply(200, purchase({ disputed: true })))).status).toBe("revoked");
    expect((await verify(reply(200, purchase({ disputed: true, dispute_won: true })))).status).toBe("valid");
  });
  it("never turns outages into valid or invalid", async () => {
    expect((await verify(reply(500, {}))).status).toBe("unavailable");
    expect((await verify(reply(429, {}))).status).toBe("unavailable");
    expect((await verify(async () => { throw new Error("network"); })).status).toBe("unavailable");
  });
});

describe("effectivePlanId with expiring passes", () => {
  const now = new Date("2027-06-01T00:00:00Z");
  const pass = (end: string | null, status: "active" | "canceled" = "active") => ({ plan: "plus" as const, status, providerRef: "gumroad:abc", currentPeriodEnd: end });
  it("counts a pass until it ends, never after, never when canceled", () => {
    expect(effectivePlanId([pass("2027-12-01T00:00:00Z")], now)).toBe("plus");
    expect(effectivePlanId([pass("2027-05-31T23:59:59Z")], now)).toBe("free");
    expect(effectivePlanId([pass(null)], now)).toBe("free");
    expect(effectivePlanId([pass("2027-12-01T00:00:00Z", "canceled")], now)).toBe("free");
  });
  it("does not expire Stripe rows by date, and Pro still wins", () => {
    expect(effectivePlanId([{ plan: "plus", status: "active", providerRef: "sub_1", currentPeriodEnd: "2020-01-01T00:00:00Z" }], now)).toBe("plus");
    expect(effectivePlanId([pass("2027-12-01T00:00:00Z"), { plan: "pro", status: "active", providerRef: "sub_2", currentPeriodEnd: null }], now)).toBe("pro");
  });
});

describe("redeeming and re-checking a pass (local backend)", () => {
  let backend: Backend;
  let ctxA: AuthedContext;
  let ctxB: AuthedContext;
  const ok: LicenseCheck = { status: "valid", saleId: "S1" };

  async function user(email: string): Promise<AuthedContext> {
    const up = await backend.auth.signUp({ email, password: "a-long-test-password-1", displayName: "Tester" });
    if (!up.ok || up.value.status !== "signed-in") throw new Error("sign-up failed");
    const u = await backend.auth.getUser(up.value.tokens);
    if (!u) throw new Error("no user");
    return { user: u, tokens: up.value.tokens };
  }

  beforeEach(async () => {
    backend = createLocalBackend(path.join(mkdtempSync(path.join(os.tmpdir(), "samiam-pass-")), "db.json"));
    ctxA = await user("a@example.com");
    ctxB = await user("b@example.com");
    resetPassLookups();
  });

  const deps = (verify: () => Promise<LicenseCheck>, now?: Date) => ({ passes: backend.passes!, productId: PRODUCT, verify, now: now ? () => now : undefined });

  it("grants Plus for 12 months and shows it in the summary", async () => {
    expect(await backend.data.getPlan(ctxA)).toBe("free");
    const res = await redeemPass(ctxA.user.id, KEY.toLowerCase(), deps(async () => ok));
    expect(res.ok).toBe(true);
    expect(await backend.data.getPlan(ctxA)).toBe("plus");
    const summary = await backend.passes!.summary(ctxA.user.id);
    expect(summary?.status).toBe("active");
    expect(Date.parse(summary!.expiresAt)).toBeGreaterThan(Date.now() + 360 * 86400000);
    // The pass is not a Stripe subscription: no billing portal for it.
    expect(await backend.data.getSubscription(ctxA)).toBeNull();
  });
  it("binds one key to one account", async () => {
    await redeemPass(ctxA.user.id, KEY, deps(async () => ok));
    const other = await redeemPass(ctxB.user.id, KEY, deps(async () => ok));
    expect(other).toEqual({ ok: false, error: expect.stringContaining("another account") });
    expect(await backend.data.getPlan(ctxB)).toBe("free");
    const again = await redeemPass(ctxA.user.id, KEY, deps(async () => ok));
    expect(again.ok).toBe(true);
  });
  it("allows only one live pass per account", async () => {
    await redeemPass(ctxA.user.id, KEY, deps(async () => ok));
    const second = await redeemPass(ctxA.user.id, KEY2, deps(async () => ok));
    expect(second).toEqual({ ok: false, error: expect.stringContaining("already have an active") });
  });
  it("redeems nothing for invalid, refunded or unreachable keys", async () => {
    for (const status of ["invalid", "revoked", "unavailable"] as const) {
      const r = await redeemPass(ctxA.user.id, KEY, deps(async () => ({ status })));
      expect(r.ok).toBe(false);
    }
    expect((await redeemPass(ctxA.user.id, "nope", deps(async () => ok))).ok).toBe(false);
    expect(await backend.data.getPlan(ctxA)).toBe("free");
    expect(await backend.passes!.summary(ctxA.user.id)).toBeNull();
  });
  it("stops counting after the 12 months", async () => {
    await redeemPass(ctxA.user.id, KEY, deps(async () => ok, new Date("2025-01-01T00:00:00Z")));
    expect(await backend.data.getPlan(ctxA)).toBe("free");
    expect((await backend.passes!.summary(ctxA.user.id))?.status).toBe("expired");
  });
  it("lets an expired pass holder redeem a new key", async () => {
    await redeemPass(ctxA.user.id, KEY, deps(async () => ok, new Date("2025-01-01T00:00:00Z")));
    const r = await redeemPass(ctxA.user.id, KEY2, deps(async () => ok));
    expect(r.ok).toBe(true);
    expect(await backend.data.getPlan(ctxA)).toBe("plus");
  });
  it("re-checks a stale pass: an outage or a good answer keeps it", async () => {
    await redeemPass(ctxA.user.id, KEY, deps(async () => ok));
    const later = Date.now() + 2 * 86400000;
    // fresh pass: no call to Gumroad at all
    let calls = 0;
    expect(await recheckPass(ctxA.user.id, { ...deps(async () => { calls++; return ok; }), nowMs: Date.now() })).toBe("unchanged");
    expect(calls).toBe(0);
    resetPassLookups();
    expect(await recheckPass(ctxA.user.id, { ...deps(async () => ({ status: "unavailable" })), nowMs: later })).toBe("unchanged");
    expect(await backend.data.getPlan(ctxA)).toBe("plus");
    resetPassLookups();
    expect(await recheckPass(ctxA.user.id, { ...deps(async () => ok), nowMs: later })).toBe("unchanged");
  });
  it("ends the pass when the stale check says refunded", async () => {
    await redeemPass(ctxA.user.id, KEY, deps(async () => ok));
    const later = Date.now() + 3 * 86400000;
    expect(await recheckPass(ctxA.user.id, { ...deps(async () => ({ status: "revoked" })), nowMs: later })).toBe("revoked");
    expect(await backend.data.getPlan(ctxA)).toBe("free");
    expect((await backend.passes!.summary(ctxA.user.id))?.status).toBe("revoked");
    const again = await redeemPass(ctxA.user.id, KEY, deps(async () => ok));
    expect(again.ok).toBe(false);
  });
  it("hashes keys with SHA-256 so the stored subscription reference never contains the key", () => {
    expect(hashKey(KEY)).toMatch(/^[0-9a-f]{64}$/);
  });
});
