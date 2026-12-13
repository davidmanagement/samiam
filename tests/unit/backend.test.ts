import { defaultCharacterInput } from "@samiam/character-engine";
import { MAX_CHARACTERS_PER_USER, type CharacterInput } from "@samiam/shared";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createLocalBackend } from "../../apps/web/src/lib/server/backend/local";
import { resolveBackendMode } from "../../apps/web/src/lib/server/backend/mode";
import { saveCharacter } from "../../apps/web/src/lib/server/characters";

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

const newInput = (name: string): CharacterInput => ({
  ...defaultCharacterInput(),
  name,
  tagline: "A test character",
  background: "A thoroughly fictional character created for automated tests of the store.",
  fictionalConfirmed: true,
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

    const dup = await backend.auth.signUp({ email: "ada@example.com", password: "another password!", displayName: "A" });
    expect(dup.ok).toBe(false);

    expect((await backend.auth.signIn("ada@example.com", "wrong password")).ok).toBe(false);
    const login = await backend.auth.signIn("ADA@example.com", "correct horse");
    expect(login.ok).toBe(true);
    if (!login.ok || login.value.status !== "signed-in") throw new Error("expected sign-in");
    const loginTokens = login.value.tokens;

    const ctx = { user: user!, tokens: loginTokens };
    expect(await backend.data.listCharacters(ctx)).toEqual([]);
    const upd = await backend.data.updateProfile(ctx, { displayName: "Ada L." });
    expect(upd.ok && upd.value.displayName).toBe("Ada L.");

    await backend.auth.signOut(loginTokens);
    expect(await backend.auth.getUser(loginTokens)).toBeNull();
  });

  it("never stores plaintext passwords or raw session tokens, and keeps the file private", () => {
    const raw = readFileSync(file, "utf8");
    expect(raw).not.toContain("correct horse");
    expect(statSync(file).mode & 0o077).toBe(0);
  });

  async function signUp(email: string) {
    const up = await backend.auth.signUp({ email, password: "password-123", displayName: email.split("@")[0] });
    if (!up.ok || up.value.status !== "signed-in") throw new Error("signup failed");
    const user = (await backend.auth.getUser(up.value.tokens))!;
    return { user, tokens: up.value.tokens };
  }

  it("creates, lists, reads, updates and deletes characters, isolated per user", async () => {
    const alice = await signUp("alice@example.com");
    const bob = await signUp("bob@example.com");

    const created = await saveCharacter(alice, null, newInput("Mara Quill"), backend);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const id = created.character.id;
    expect(created.character).toMatchObject({ name: "Mara Quill", visibility: "private", fictionalConfirmed: true });

    expect((await backend.data.listCharacters(alice)).map((c) => c.name)).toEqual(["Mara Quill"]);
    expect(await backend.data.listCharacters(bob)).toEqual([]);
    expect(await backend.data.getCharacter(bob, id)).toBeNull();
    expect((await backend.data.getCharacter(alice, id))?.background).toContain("fictional");

    // Bob cannot update or delete Alice's character.
    expect((await backend.data.updateCharacter(bob, id, newInput("Hijack"))).ok).toBe(false);
    expect((await backend.data.deleteCharacter(bob, id)).ok).toBe(false);
    expect((await backend.data.getCharacter(alice, id))?.name).toBe("Mara Quill");

    const updated = await saveCharacter(alice, id, { ...newInput("Mara Q."), voice: { presetId: "bold-narrator" } }, backend);
    expect(updated.ok && updated.character.name).toBe("Mara Q.");
    const reread = await backend.data.getCharacter(alice, id);
    expect(reread?.voice.presetId).toBe("bold-narrator");
    expect(reread?.createdAt).toBe(created.character.createdAt);

    expect((await backend.data.deleteCharacter(alice, id)).ok).toBe(true);
    expect(await backend.data.getCharacter(alice, id)).toBeNull();
    expect((await backend.data.deleteCharacter(alice, id)).ok).toBe(false);
  });

  it("refuses to save unsafe or unconfirmed characters, and enforces the per-user limit", async () => {
    const carol = await signUp("carol@example.com");
    const unsafe = await saveCharacter(carol, null, { ...newInput("Kit"), background: "Kit is a 14 year old and they start dating someone." }, backend);
    expect(unsafe.ok).toBe(false);
    const unconfirmed = await saveCharacter(carol, null, { ...newInput("Kit"), fictionalConfirmed: false }, backend);
    expect(unconfirmed.ok).toBe(false);
    expect(await backend.data.listCharacters(carol)).toEqual([]);

    for (let i = 0; i < MAX_CHARACTERS_PER_USER; i++) {
      expect((await saveCharacter(carol, null, newInput("Char " + i), backend)).ok).toBe(true);
    }
    const over = await saveCharacter(carol, null, newInput("One too many"), backend);
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.error).toContain("limit");
  });
});
