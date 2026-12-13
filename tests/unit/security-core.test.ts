import { describe, expect, it } from "vitest";
import { buildCsp, newNonce, STATIC_SECURITY_HEADERS } from "../../apps/web/src/lib/server/security/csp";
import { cookieName, evaluateSession, sessionPolicy } from "../../apps/web/src/lib/server/security/cookies";
import { decodeJwtClaims, jwtAal, jwtSecondsLeft } from "../../apps/web/src/lib/server/security/jwt";
import { checkRateLimits, memoryHit, rateKey, resetRateLimits } from "../../apps/web/src/lib/server/security/ratelimit";
import { base32Decode, base32Encode, totpCode, verifyTotp } from "../../apps/web/src/lib/server/security/totp";

const jwt = (claims: object) => "h." + Buffer.from(JSON.stringify(claims)).toString("base64url") + ".s";

describe("TOTP (RFC 6238)", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  it("matches the RFC test vector and round-trips base32", () => {
    expect(secret).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Decode(secret).toString()).toBe("12345678901234567890");
    expect(totpCode(secret, 59_000)).toBe("287082");
    expect(totpCode(secret, 1111111109_000)).toBe("081804");
  });
  it("accepts one step of clock drift, rejects the rest and bad input", () => {
    const t = 1_700_000_000_000;
    expect(verifyTotp(secret, totpCode(secret, t), t)).toBe(true);
    expect(verifyTotp(secret, totpCode(secret, t - 30_000), t)).toBe(true);
    expect(verifyTotp(secret, totpCode(secret, t + 30_000), t)).toBe(true);
    expect(verifyTotp(secret, totpCode(secret, t - 90_000), t)).toBe(false);
    expect(verifyTotp(secret, "12345", t)).toBe(false);
    expect(verifyTotp(secret, "abcdef", t)).toBe(false);
    expect(verifyTotp(secret, totpCode(secret, t).replace(/(\d{3})(\d{3})/, "$1 $2"), t)).toBe(true);
  });
});

describe("rate limiting", () => {
  it("allows up to the limit inside a window, then blocks with a retry time, then resets", () => {
    const t = 1_000_000;
    expect(memoryHit("k1", 3, 60, t).allowed).toBe(true);
    expect(memoryHit("k1", 3, 60, t + 1).allowed).toBe(true);
    expect(memoryHit("k1", 3, 60, t + 2).allowed).toBe(true);
    const blocked = memoryHit("k1", 3, 60, t + 3_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(50);
    expect(memoryHit("k1", 3, 60, t + 61_000).allowed).toBe(true);
  });
  it("hashes identifiers so no raw emails or IPs are used as keys", () => {
    const key = rateKey("login", "Victim@Example.com");
    expect(key).not.toContain("victim");
    expect(key).toBe(rateKey("login", " victim@example.com "));
  });
  it("applies every rule, relaxes only IP rules in tests, and uses the shared counter when present", async () => {
    resetRateLimits();
    const rules = [
      { scope: "t-ip", id: "1.2.3.4", limit: 1, windowSec: 60, relaxable: true },
      { scope: "t-acct", id: "a@b.co", limit: 2, windowSec: 60 },
    ];
    const env = { SAMIAM_RATE_LIMIT_RELAX: "1000" };
    expect((await checkRateLimits(rules, { env })).allowed).toBe(true);
    expect((await checkRateLimits(rules, { env })).allowed).toBe(true); // IP rule relaxed
    const third = await checkRateLimits(rules, { env });
    expect(third.allowed).toBe(false); // account rule is never relaxed
    resetRateLimits();
    const calls: string[] = [];
    const durable = async (key: string) => { calls.push(key); return false; };
    expect((await checkRateLimits([{ scope: "t-db", id: "x", limit: 5, windowSec: 60 }], { durable, env: {} })).allowed).toBe(false);
    expect(calls).toHaveLength(1);
    const failing = async () => { throw new Error("db down"); };
    expect((await checkRateLimits([{ scope: "t-db2", id: "x", limit: 5, windowSec: 60 }], { durable: failing, env: {} })).allowed).toBe(true);
  });
});

describe("security headers", () => {
  it("builds a strict nonce-based CSP that still allows the video, audio and Stripe redirects", () => {
    const csp = buildCsp({ nonce: "abc123", supabaseOrigin: "https://x.supabase.co" });
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(csp).not.toMatch(/script-src[^;]*unsafe-eval/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("media-src 'self' blob: data:");
    expect(csp).toContain("connect-src 'self' https://x.supabase.co");
    expect(csp).toContain("form-action 'self' https://checkout.stripe.com https://billing.stripe.com");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(buildCsp({ nonce: "n", dev: true })).toContain("'unsafe-eval'");
  });
  it("generates unpredictable nonces and ships the standard static headers", () => {
    expect(newNonce()).not.toBe(newNonce());
    const names = STATIC_SECURITY_HEADERS.map((h) => h.key);
    for (const h of ["Strict-Transport-Security", "X-Frame-Options", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy"]) expect(names).toContain(h);
    expect(STATIC_SECURITY_HEADERS.find((h) => h.key === "Strict-Transport-Security")?.value).toMatch(/max-age=63072000/);
  });
});

describe("session timing and cookies", () => {
  it("enforces idle timeout and absolute lifetime, and treats missing timestamps as fresh", () => {
    const policy = sessionPolicy({});
    const now = 10_000_000_000;
    expect(evaluateSession({ now, seen: now - 60_000, born: now - 3600_000, policy })).toBe("ok");
    expect(evaluateSession({ now, seen: now - policy.idleMs - 1, born: now - 3600_000, policy })).toBe("idle");
    expect(evaluateSession({ now, seen: now, born: now - policy.absoluteMs - 1, policy })).toBe("expired");
    expect(evaluateSession({ now, policy })).toBe("ok");
  });
  it("reads timeout overrides within sane bounds", () => {
    expect(sessionPolicy({ SAMIAM_IDLE_TIMEOUT_MINUTES: "30" }).idleMs).toBe(30 * 60_000);
    expect(sessionPolicy({ SAMIAM_IDLE_TIMEOUT_MINUTES: "1" }).idleMs).toBe(12 * 60 * 60_000);
    expect(sessionPolicy({ SAMIAM_SESSION_MAX_DAYS: "7" }).absoluteMs).toBe(7 * 86_400_000);
  });
  it("uses __Host- cookie names in production only", () => {
    expect(cookieName("samiam_session", { NODE_ENV: "production" })).toBe("__Host-samiam_session");
    expect(cookieName("samiam_session", { NODE_ENV: "production", SAMIAM_INSECURE_COOKIES: "true" })).toBe("samiam_session");
    expect(cookieName("samiam_session", { NODE_ENV: "development" })).toBe("samiam_session");
  });
  it("decodes JWT claims without trusting them blindly", () => {
    const t = jwt({ aal: "aal2", exp: 2_000_000_100 });
    expect(decodeJwtClaims(t)?.aal).toBe("aal2");
    expect(jwtAal(t)).toBe("aal2");
    expect(jwtSecondsLeft(t, 2_000_000_000_000)).toBe(100);
    expect(decodeJwtClaims("not-a-jwt")).toBeNull();
    expect(jwtAal("opaque-local-token")).toBeNull();
    expect(jwtAal(jwt({}))).toBeNull();
  });
});
