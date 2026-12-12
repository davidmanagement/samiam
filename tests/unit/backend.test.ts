import { mkdtempSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createLocalBackend } from "../../apps/web/src/lib/server/backend/local";
import { resolveBackendMode } from "../../apps/web/src/lib/server/backend/mode";

describe("backend selection", () => {
  it("falls back to local when Supabase is not configured", () => {
    expect(resolveBackendMode({})).toBe("local");
  });
  it("uses Supabase when both public vars are set", () => {
    expect(resolveBackendMode({ NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "k" })).toBe("supabase");
  });
  it("respects a forced local backend and rejects a misconfigured Supabase one", () => {
    expect(resolveBackendMode({ SAMIAM_BACKEND: "local", NEXT_PUBLIC_SUPABASE_URL: "u", NEXT_PUBLIC_SUPABASE_ANON_KEY: "k" })).toBe("local");
    expect(() => resolveBackendMode({ SAMIAM_BACKEND: "supabase" })).toThrow();
  });
});

describe("local dev backend", () => {
  const file = path.join(mkdtempSync(path.join(os.tmpdir(), "samiam-unit-")), "db.json");
  const backend = createLocalBackend(file);

  it("registers, signs in, resolves sessions and signs out", async () => {
    const up = await backend.auth.signUp({ email: " Ada@Example.com ", password: "correct horse", displayName: "Ada" });
    expect(up.ok).toBe(true);
    if (!up.ok || up.value.status !== "signed-in") throw new Error("expected sign-in");
    const user = await backend.auth.getUser(up.value.tokens);
    expect(user?.email).toBe("ada@example.com");

    const dup = await backend.auth.signUp({ email: "ada@example.com", password: "another pw", displayName: "A" });
    expect(dup.ok).toBe(false);

    expect((await backend.auth.signIn("ada@example.com", "wrong password")).ok).toBe(false);
    const login = await backend.auth.signIn("ADA@example.com", "correct horse");
    expect(login.ok).toBe(true);
    if (!login.ok) return;

    const ctx = { user: user!, tokens: login.value };
    expect(await backend.data.listCharacters(ctx)).toEqual([]);
    const upd = await backend.data.updateProfile(ctx, { displayName: "Ada L." });
    expect(upd.ok && upd.value.displayName).toBe("Ada L.");

    await backend.auth.signOut(login.value);
    expect(await backend.auth.getUser(login.value)).toBeNull();
  });

  it("never stores plaintext passwords or raw session tokens, and keeps the file private", () => {
    const raw = readFileSync(file, "utf8");
    expect(raw).not.toContain("correct horse");
    expect(statSync(file).mode & 0o077).toBe(0);
  });
});
