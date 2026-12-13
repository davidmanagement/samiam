import { passwordStrength, validatePassword, PASSWORD_MIN } from "@samiam/shared";
import { describe, expect, it, vi } from "vitest";
import { BREACHED_MESSAGE, checkBreachedPassword } from "../../apps/web/src/lib/server/security/hibp";
import { checkNewPassword } from "../../apps/web/src/lib/server/security/password-check";
import { createHash } from "node:crypto";

describe("password policy", () => {
  it("requires at least 12 characters", () => {
    expect(PASSWORD_MIN).toBe(12);
    expect(validatePassword("Abcdef1!xyz")).toMatch(/at least 12/);
    expect(validatePassword("a".repeat(129))).toMatch(/at most/);
    expect(validatePassword("purple-orbit-kettle")).toBeNull();
  });
  it("rejects common, patterned and personal passwords", () => {
    expect(validatePassword("passwordpassword")).toMatch(/too common/);
    expect(validatePassword("aaaaaaaaaaaaaa")).toMatch(/too common/);
    expect(validatePassword("123456789012345")).toMatch(/too common/);
    expect(validatePassword("ada-lovelace-rocks", { email: "lovelace@example.com" })).toMatch(/email/);
    expect(validatePassword("robin-hood-1234x", { displayName: "Robin Hood" })).toMatch(/name/);
  });
  it("scores strength for the live meter", () => {
    expect(passwordStrength("").score).toBe(0);
    expect(passwordStrength("short").label).toBe("Too short");
    expect(passwordStrength("passwordpassword").acceptable).toBe(false);
    const fair = passwordStrength("abcdefghijkm");
    const strong = passwordStrength("correct horse battery staple 7!");
    expect(strong.acceptable).toBe(true);
    expect(strong.score).toBeGreaterThan(fair.score);
    expect(strong.score).toBe(4);
  });
});

const sha1 = (s: string) => createHash("sha1").update(s).digest("hex").toUpperCase();

describe("breached-password check (Have I Been Pwned range API, k-anonymity)", () => {
  const mockFetch = (body: string, status = 200) => vi.fn(async () => new Response(body, { status })) as unknown as typeof fetch;

  it("sends only the 5-character hash prefix and flags a match", async () => {
    const pw = "hunter2hunter2";
    const hash = sha1(pw);
    const f = mockFetch("0000000000000000000000000000000000A:2\r\n" + hash.slice(5) + ":4821\r\n");
    expect(await checkBreachedPassword(pw, { fetchImpl: f, env: {} })).toBe("breached");
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.pwnedpasswords.com/range/" + hash.slice(0, 5));
    expect(url).not.toContain(hash.slice(5));
    expect((init.headers as Record<string, string>)["Add-Padding"]).toBe("true");
  });
  it("treats padding rows (count 0) and absent hashes as clean", async () => {
    const pw = "a-unique-passphrase-here";
    expect(await checkBreachedPassword(pw, { fetchImpl: mockFetch(sha1(pw).slice(5) + ":0\r\nABC:3"), env: {} })).toBe("clean");
    expect(await checkBreachedPassword(pw, { fetchImpl: mockFetch("ABC:3"), env: {} })).toBe("clean");
  });
  it("fails open when the service is down, slow or switched off", async () => {
    expect(await checkBreachedPassword("x".repeat(14), { fetchImpl: mockFetch("", 503), env: {} })).toBe("unknown");
    const boom = vi.fn(async () => { throw new Error("network"); }) as unknown as typeof fetch;
    expect(await checkBreachedPassword("x".repeat(14), { fetchImpl: boom, env: {} })).toBe("unknown");
    const never = vi.fn();
    expect(await checkBreachedPassword("x".repeat(14), { fetchImpl: never as unknown as typeof fetch, env: { SAMIAM_HIBP: "off" } })).toBe("unknown");
    expect(never).not.toHaveBeenCalled();
  });
  it("checkNewPassword combines the offline rules and the breach check", async () => {
    expect(await checkNewPassword("short", {}, async () => "clean")).toMatch(/at least 12/);
    expect(await checkNewPassword("purple-orbit-kettle", {}, async () => "breached")).toBe(BREACHED_MESSAGE);
    expect(await checkNewPassword("purple-orbit-kettle", {}, async () => "unknown")).toBeNull();
    expect(await checkNewPassword("purple-orbit-kettle", {}, async () => "clean")).toBeNull();
  });
});
