import { defaultCharacterInput } from "@samiam/character-engine";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAccountExport } from "../../apps/web/src/lib/server/account-export";
import { createLocalBackend } from "../../apps/web/src/lib/server/backend/local";
import { createSupabaseBackend } from "../../apps/web/src/lib/server/backend/supabase";
import type { AuthedContext, SessionTokens } from "../../apps/web/src/lib/server/backend/types";
import { totpCode } from "../../apps/web/src/lib/server/security/totp";
import { saveCharacter } from "../../apps/web/src/lib/server/characters";

const PW = "correct horse battery";
const fresh = () => createLocalBackend(path.join(mkdtempSync(path.join(os.tmpdir(), "samiam-sec-")), "db.json"));

async function signUp(backend: ReturnType<typeof fresh>, email: string): Promise<AuthedContext> {
  const up = await backend.auth.signUp({ email, password: PW, displayName: email.split("@")[0] });
  if (!up.ok || up.value.status !== "signed-in") throw new Error("signup failed");
  const user = await backend.auth.getUser(up.value.tokens);
  return { user: user!, tokens: up.value.tokens };
}

describe("local backend: two-step login", () => {
  it("enrolls, enforces the code at login, and blocks first-factor-only sessions", async () => {
    const backend = fresh();
    const ctx = await signUp(backend, "mfa@example.com");
    const enrolled = await backend.auth.mfaEnroll(ctx.tokens);
    if (!enrolled.ok) throw new Error("enroll failed");
    expect((await backend.auth.mfaFactors(ctx.tokens))[0].verified).toBe(false);

    const bad = await backend.auth.mfaVerify(ctx.tokens, enrolled.value.factorId, "000000");
    expect(bad.ok).toBe(false);
    const good = await backend.auth.mfaVerify(ctx.tokens, enrolled.value.factorId, totpCode(enrolled.value.secret));
    expect(good.ok).toBe(true);
    expect((await backend.auth.mfaFactors(ctx.tokens))[0].verified).toBe(true);

    // Password alone no longer gives a usable session.
    const login = await backend.auth.signIn("mfa@example.com", PW);
    if (!login.ok || login.value.status !== "mfa-required") throw new Error("expected mfa-required");
    expect(await backend.auth.getUser(login.value.tokens)).toBeNull();
    expect((await backend.auth.signIn("mfa@example.com", "wrong password")).ok).toBe(false);

    expect((await backend.auth.mfaVerify(login.value.tokens, login.value.factorId, "123456")).ok).toBe(false);
    expect(await backend.auth.getUser(login.value.tokens)).toBeNull();
    const second = await backend.auth.mfaVerify(login.value.tokens, login.value.factorId, totpCode(enrolled.value.secret));
    expect(second.ok).toBe(true);
    expect((await backend.auth.getUser(login.value.tokens))?.email).toBe("mfa@example.com");
  });

  it("only turns two-step login off from a second-factor session", async () => {
    const backend = fresh();
    const ctx = await signUp(backend, "off@example.com");
    const e = await backend.auth.mfaEnroll(ctx.tokens);
    if (!e.ok) throw new Error("enroll failed");
    await backend.auth.mfaVerify(ctx.tokens, e.value.factorId, totpCode(e.value.secret));
    const login = await backend.auth.signIn("off@example.com", PW);
    if (!login.ok || login.value.status !== "mfa-required") throw new Error("expected mfa-required");
    expect((await backend.auth.mfaUnenroll(login.value.tokens, e.value.factorId)).ok).toBe(false);
    expect((await backend.auth.mfaEnroll(login.value.tokens)).ok).toBe(false);
    expect((await backend.auth.mfaUnenroll(ctx.tokens, e.value.factorId)).ok).toBe(true);
    const again = await backend.auth.signIn("off@example.com", PW);
    expect(again.ok && again.value.status).toBe("signed-in");
  });
});

describe("local backend: sessions, passwords, deletion, export", () => {
  it("signs out this session, all sessions, or all the others", async () => {
    const backend = fresh();
    const a = await signUp(backend, "scope@example.com");
    const tokens = async () => {
      const r = await backend.auth.signIn("scope@example.com", PW);
      if (!r.ok || r.value.status !== "signed-in") throw new Error("login failed");
      return r.value.tokens;
    };
    const b = await tokens();
    const c = await tokens();
    await backend.auth.signOut(a.tokens, "others");
    expect(await backend.auth.getUser(a.tokens)).not.toBeNull();
    expect(await backend.auth.getUser(b)).toBeNull();
    expect(await backend.auth.getUser(c)).toBeNull();
    const d = await tokens();
    await backend.auth.signOut(d, "local");
    expect(await backend.auth.getUser(d)).toBeNull();
    expect(await backend.auth.getUser(a.tokens)).not.toBeNull();
    await backend.auth.signOut(a.tokens, "global");
    expect(await backend.auth.getUser(a.tokens)).toBeNull();
  });

  it("re-checks passwords and changes them (old one stops working)", async () => {
    const backend = fresh();
    const ctx = await signUp(backend, "pw@example.com");
    expect(await backend.auth.verifyPassword("pw@example.com", PW)).toBe(true);
    expect(await backend.auth.verifyPassword("pw@example.com", "nope nope nope")).toBe(false);
    expect(await backend.auth.verifyPassword("ghost@example.com", PW)).toBe(false);
    expect((await backend.auth.changePassword(ctx.tokens, "short")).ok).toBe(false);
    expect((await backend.auth.changePassword(ctx.tokens, "a brand new passphrase")).ok).toBe(true);
    expect((await backend.auth.signIn("pw@example.com", PW)).ok).toBe(false);
    expect((await backend.auth.signIn("pw@example.com", "a brand new passphrase")).ok).toBe(true);
  });

  it("rejects short and email-based passwords at sign-up", async () => {
    const backend = fresh();
    expect((await backend.auth.signUp({ email: "x@example.com", password: "elevenchars", displayName: "X" })).ok).toBe(false);
    expect((await backend.auth.signUp({ email: "jessica@example.com", password: "jessica-is-great", displayName: "J" })).ok).toBe(false);
  });

  it("exports only the user's own data, then deletes the account and everything in it", async () => {
    const backend = fresh();
    const alice = await signUp(backend, "alice-del@example.com");
    const bob = await signUp(backend, "bob-del@example.com");
    for (const [ctx, name] of [[alice, "Mara"], [bob, "Bobby"]] as const) {
      const saved = await saveCharacter(ctx, null, { ...defaultCharacterInput(), name, tagline: "t", background: "A fictional character made for an automated test of account export.", fictionalConfirmed: true }, backend);
      if (!saved.ok) throw new Error("save failed");
      const conv = await backend.data.createConversation(ctx, saved.character.id);
      if (!conv.ok) throw new Error("conv failed");
      await backend.data.appendMessage(ctx, conv.value.id, { role: "user", content: name + " secret message" });
    }
    const exported = await buildAccountExport(backend, alice, new Date("2026-12-12T00:00:00Z"));
    const text = JSON.stringify(exported);
    expect(exported.account.email).toBe("alice-del@example.com");
    expect(exported.characters).toHaveLength(1);
    expect(text).toContain("Mara secret message");
    expect(text).not.toContain("Bobby");
    expect(text).not.toMatch(/passwordHash|salt|accessToken/);

    expect((await backend.data.deleteAccount(alice)).ok).toBe(true);
    expect(await backend.auth.getUser(alice.tokens)).toBeNull();
    expect((await backend.auth.signIn("alice-del@example.com", PW)).ok).toBe(false);
    const bobExport = await buildAccountExport(backend, bob);
    expect(bobExport.characters).toHaveLength(1);
    expect(bobExport.conversations[0].messages).toHaveLength(1);
  });
});

describe("supabase backend: calls Supabase Auth with the user's own token", () => {
  const original = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = original;
  });
  const URL_ = "https://proj.supabase.co";
  const tokens: SessionTokens = { accessToken: "aal1-token" };

  function stub(handler: (url: string, init: RequestInit) => { status?: number; body?: unknown }) {
    const calls: { url: string; method: string; auth: string | undefined; body: unknown }[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = String(input);
      const headers = new Headers(init.headers);
      calls.push({ url, method: init.method ?? "GET", auth: headers.get("authorization") ?? undefined, body: init.body ? JSON.parse(String(init.body)) : undefined });
      const r = handler(url, init);
      return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200, headers: { "Content-Type": "application/json" } });
    }) as typeof fetch;
    return calls;
  }

  it("verifies a login code with challenge then verify, and returns the upgraded session", async () => {
    const calls = stub((url) => (url.endsWith("/challenge") ? { body: { id: "ch1" } } : { body: { access_token: "aal2-token", refresh_token: "r2" } }));
    const backend = createSupabaseBackend(URL_, "anon");
    const res = await backend.auth.mfaVerify(tokens, "f1", "123 456");
    expect(res).toEqual({ ok: true, value: { accessToken: "aal2-token", refreshToken: "r2" } });
    expect(calls.map((c) => c.url)).toEqual([URL_ + "/auth/v1/factors/f1/challenge", URL_ + "/auth/v1/factors/f1/verify"]);
    expect(calls[1].body).toEqual({ challenge_id: "ch1", code: "123456" });
    expect(calls.every((c) => c.auth === "Bearer aal1-token")).toBe(true);
  });

  it("rejects malformed codes without calling Supabase, and wrong codes with a generic message", async () => {
    const calls = stub(() => ({ status: 422, body: { msg: "Invalid TOTP code entered" } }));
    const backend = createSupabaseBackend(URL_, "anon");
    expect((await backend.auth.mfaVerify(tokens, "f1", "12ab56")).ok).toBe(false);
    expect(calls).toHaveLength(0);
    const wrong = await backend.auth.mfaVerify(tokens, "f1", "123456");
    expect(wrong.ok).toBe(false);
  });

  it("scopes sign-out (local, global, others) and changes passwords through the user's token", async () => {
    const calls = stub(() => ({}));
    const backend = createSupabaseBackend(URL_, "anon");
    await backend.auth.signOut(tokens);
    await backend.auth.signOut(tokens, "global");
    await backend.auth.signOut(tokens, "others");
    expect(calls.map((c) => c.url.split("/auth/v1")[1])).toEqual(["/logout?scope=local", "/logout?scope=global", "/logout?scope=others"]);
    calls.length = 0;
    const changed = await backend.auth.changePassword(tokens, "a long new password");
    expect(changed.ok).toBe(true);
    expect(calls[0]).toMatchObject({ method: "PUT", url: URL_ + "/auth/v1/user", auth: "Bearer aal1-token", body: { password: "a long new password" } });
  });

  it("lists only authenticator factors and clears abandoned enrollments before starting a new one", async () => {
    const calls = stub((url, init) => {
      if (url.endsWith("/user")) return { body: { factors: [{ id: "old", factor_type: "totp", status: "unverified" }, { id: "ph", factor_type: "phone", status: "verified" }] } };
      if (init.method === "DELETE") return { body: {} };
      return { body: { id: "new1", totp: { qr_code: "data:image/svg+xml;utf-8,<svg/>", secret: "SECRET", uri: "otpauth://totp/x" } } };
    });
    const backend = createSupabaseBackend(URL_, "anon");
    const res = await backend.auth.mfaEnroll(tokens);
    expect(res).toMatchObject({ ok: true, value: { factorId: "new1", secret: "SECRET" } });
    expect(calls.some((c) => c.method === "DELETE" && c.url.endsWith("/factors/old"))).toBe(true);
    expect(calls.some((c) => c.url.endsWith("/factors/ph"))).toBe(false);
  });

  it("password reset always resolves the same way", async () => {
    const calls = stub(() => ({ status: 429, body: {} }));
    const backend = createSupabaseBackend(URL_, "anon");
    await expect(backend.auth.requestPasswordReset("someone@example.com", "https://site/reset-password")).resolves.toBeUndefined();
    expect(calls[0].url).toContain("/recover?redirect_to=" + encodeURIComponent("https://site/reset-password"));
    globalThis.fetch = vi.fn(async () => { throw new Error("offline"); }) as typeof fetch;
    await expect(backend.auth.requestPasswordReset("someone@example.com", "https://site/reset-password")).resolves.toBeUndefined();
  });

  it("only offers the shared rate-limit counter when a service role key is configured", () => {
    expect(createSupabaseBackend(URL_, "anon").rateLimit).toBeNull();
    expect(createSupabaseBackend(URL_, "anon", "service").rateLimit).toBeTypeOf("function");
  });
});
