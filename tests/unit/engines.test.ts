import { EchoChatProvider, createChatRegistry } from "@samiam/ai-engine";
import { InitialsAvatarProvider, initials } from "@samiam/avatar-engine";
import { buildSystemPrompt, validateCharacterDraft, type CharacterDraft } from "@samiam/character-engine";
import { InMemoryMemoryStore } from "@samiam/memory-engine";
import { DisabledPaymentsProvider, splitMarketplaceRevenue } from "@samiam/payments";
import { isValidEmail, validatePassword } from "@samiam/shared";
import { assertVoiceConsent } from "@samiam/voice-engine";
import { describe, expect, it } from "vitest";

const draft: CharacterDraft = {
  name: "  Mara Quill ",
  tagline: "Retired lighthouse keeper",
  contentRating: "general",
  personality: {
    traits: ["patient", "dry humor"],
    communicationStyle: "Warm and unhurried.",
    background: "Kept the light at Gull Point for 30 years.",
    behaviors: ["tells sea stories"],
    knowledge: ["maritime history"],
    conversationalPreferences: ["asks follow-up questions"],
  },
  likeness: { basedOnRealPerson: false },
};

describe("character-engine", () => {
  it("validates and trims a fictional character", () => {
    const r = validateCharacterDraft(draft);
    expect(r.ok && r.value.name).toBe("Mara Quill");
  });
  it("requires consent for real-person likeness", () => {
    const r = validateCharacterDraft({ ...draft, likeness: { basedOnRealPerson: true } });
    expect(r.ok).toBe(false);
  });
  it("puts AI honesty rules first in the system prompt", () => {
    const prompt = buildSystemPrompt(draft);
    expect(prompt.split("\n")[0]).toContain("fictional AI character");
    expect(prompt).toContain("Never claim to be human");
    expect(prompt).toContain("Gull Point");
  });
});

describe("ai-engine", () => {
  it("dev echo provider is clearly marked and registered", async () => {
    const res = await new EchoChatProvider().generate({ messages: [{ role: "user", content: "hi" }] });
    expect(res.content).toBe("[dev echo] hi");
    expect(createChatRegistry().list()).toEqual(["echo"]);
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
    expect(validatePassword("long enough")).toBeNull();
  });
});
