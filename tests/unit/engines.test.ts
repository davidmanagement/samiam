import { EchoChatProvider, createChatRegistry } from "@samiam/ai-engine";
import { InitialsAvatarProvider, initials } from "@samiam/avatar-engine";
import { InMemoryMemoryStore } from "@samiam/memory-engine";
import { DisabledPaymentsProvider, splitMarketplaceRevenue } from "@samiam/payments";
import { isValidEmail, validatePassword } from "@samiam/shared";
import { assertVoiceConsent, createVoiceRegistry } from "@samiam/voice-engine";
import { describe, expect, it } from "vitest";

describe("ai-engine", () => {
  it("dev echo provider is clearly marked and registered", async () => {
    const res = await new EchoChatProvider().generate({ messages: [{ role: "user", content: "hi" }] });
    expect(res.content).toBe("[dev echo] hi");
    expect(createChatRegistry().list()).toEqual(["echo", "standin"]);
    expect(() => createChatRegistry().get("nope")).toThrow(/No chat model provider/);
  });
});

describe("memory-engine", () => {
  it("recalls relevant memories first and supports forgetting", async () => {
    const store = new InMemoryMemoryStore();
    const base = { userId: "u1", characterId: "c1", kind: "fact" as const };
    await store.add({ ...base, content: "Likes hiking in autumn", importance: 2 });
    const m = await store.add({ ...base, content: "Has a dog named Pepper", importance: 2 });
    await store.add({ ...base, userId: "u2", content: "Has a dog too", importance: 5 });
    const recalled = await store.recall({ userId: "u1", characterId: "c1", query: "tell me about my dog" });
    expect(recalled[0].id).toBe(m.id);
    expect(recalled).toHaveLength(2);
    expect(await store.forgetAll("u1")).toBe(2);
  });
});

describe("voice, avatar, payments, shared", () => {
  it("blocks cloned voices without consent", () => {
    expect(assertVoiceConsent({ id: "v", label: "v", provider: "x", isCloned: true }).ok).toBe(false);
    expect(assertVoiceConsent({ id: "v", label: "v", provider: "x", isCloned: true, consentReference: "doc-1" }).ok).toBe(true);
  });
  it("registers silent and browser voice providers, and no preset voice is cloned", async () => {
    const registry = createVoiceRegistry();
    expect(registry.list()).toEqual(["silent", "browser"]);
    const voices = await registry.get("browser").listVoices();
    expect(voices.length).toBeGreaterThanOrEqual(8);
    expect(voices.every((v) => !v.isCloned)).toBe(true);
  });
  it("renders an escaped initials avatar with an AI badge", async () => {
    const a = await new InitialsAvatarProvider().render({ name: "Mara <Quill>" });
    expect(initials("Mara Quill")).toBe("MQ");
    expect(a.data).toContain("&lt;Quill&gt;");
    expect(a.data).toContain(">AI<");
  });
  it("splits marketplace revenue in whole cents", () => {
    expect(splitMarketplaceRevenue(999, 2000)).toEqual({ platformFeeCents: 200, creatorEarningsCents: 799 });
    expect(() => splitMarketplaceRevenue(1.5, 2000)).toThrow();
  });
  it("payments are disabled until configured", async () => {
    const r = await new DisabledPaymentsProvider().createCheckoutSession();
    expect(r.ok).toBe(false);
  });
  it("validates emails and passwords", () => {
    expect(isValidEmail("a@b.co")).toBe(true);
    expect(isValidEmail("nope")).toBe(false);
    expect(validatePassword("short")).not.toBeNull();
    expect(validatePassword("long enough")).not.toBeNull(); // 11 characters: the minimum is 12
    expect(validatePassword("long enough!")).toBeNull();
  });
});
