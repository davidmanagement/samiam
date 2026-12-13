import { StandInChatProvider, estimateTokens, type ChatModelProvider, type ChatRequest, type ChatStreamEvent } from "@samiam/ai-engine";
import { SAFE_REPLACEMENT, defaultCharacterInput, defaultOutputSafety } from "@samiam/character-engine";
import type { CharacterInput } from "@samiam/shared";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { makeTurnHelpers } from "../../apps/web/src/lib/server/ai";
import { createLocalBackend } from "../../apps/web/src/lib/server/backend/local";
import type { AuthedContext } from "../../apps/web/src/lib/server/backend/types";
import { runChatTurn, type ChatDeps, type ChatEvent } from "../../apps/web/src/lib/server/chat";

const backend = createLocalBackend(path.join(mkdtempSync(path.join(os.tmpdir(), "samiam-chat-")), "db.json"));
let ctx: AuthedContext;
let characterId: string;

const input: CharacterInput = {
  ...defaultCharacterInput(),
  name: "Mara Quill",
  background: "Kept the light at Gull Point for thirty years and still talks to the sea.",
  behavior: { tone: "calm", formality: "casual", boundaries: "", avoidTopics: ["politics"] },
  fictionalConfirmed: true,
};

function deps(overrides: Partial<ChatDeps> = {}): ChatDeps {
  const provider = overrides.provider ?? new StandInChatProvider(0);
  return { backend, provider, helpers: makeTurnHelpers(provider), outputSafety: defaultOutputSafety, budgetTokens: 3000, globalCap: 50, monthlyBudgetUsd: 10, ...overrides };
}

async function turn(conversationId: string, text: string, d = deps()): Promise<ChatEvent[]> {
  const out: ChatEvent[] = [];
  for await (const ev of runChatTurn(ctx, conversationId, text, d)) out.push(ev);
  return out;
}

const replyOf = (events: ChatEvent[]) => {
  const done = events.find((e) => e.type === "done");
  return done && done.type === "done" ? done.message.content : null;
};

async function newConversation() {
  const c = await backend.data.createConversation(ctx, characterId);
  if (!c.ok) throw new Error(c.error);
  return c.value.id;
}

const midnight = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
};

/** A scripted non-stand-in provider for testing the model-backed paths without any network. */
class ScriptedProvider implements ChatModelProvider {
  readonly id = "scripted";
  readonly model = "scripted-1";
  readonly pricing = { inputPerMillionUsd: 0.4, outputPerMillionUsd: 1.6 };
  readonly isStandIn = false;
  constructor(private readonly reply: (req: ChatRequest) => string | Error) {}
  async *stream(req: ChatRequest): AsyncGenerator<ChatStreamEvent> {
    const r = this.reply(req);
    if (r instanceof Error) throw r;
    for (const piece of r.match(/\S+\s*/g) ?? []) yield { type: "delta", text: piece };
    yield { type: "done", usage: { inputTokens: 1000, outputTokens: estimateTokens(r) }, model: this.model };
  }
  async generate(req: ChatRequest) {
    const r = this.reply(req);
    if (r instanceof Error) throw r;
    return { content: r, usage: { inputTokens: 100, outputTokens: 20 }, provider: this.id, model: this.model };
  }
}

beforeAll(async () => {
  const up = await backend.auth.signUp({ email: "chat@example.com", password: "correct horse", displayName: "Robin" });
  if (!up.ok || up.value.status !== "signed-in") throw new Error("signup failed");
  const user = await backend.auth.getUser(up.value.tokens);
  ctx = { user: user!, tokens: up.value.tokens };
  const c = await backend.data.createCharacter(ctx, input);
  if (!c.ok) throw new Error(c.error);
  characterId = c.value.id;
});

describe("chat turns (local backend + stand-in)", () => {
  it("streams a reply, persists both messages, titles the conversation, records usage and remembers facts", async () => {
    const id = await newConversation();
    const events = await turn(id, "Hi! My name is Robin and I live in Portland.");
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(["accepted", "delta", "done", "memory"]));
    expect(events.filter((e) => e.type === "delta").length).toBeGreaterThan(3);
    expect(replyOf(events)).toMatch(/Nice to meet you, Robin!.*AI character/);
    const messages = await backend.data.listMessages(ctx, id);
    expect(messages.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect((await backend.data.getConversation(ctx, id))?.title).toBe("Hi! My name is Robin and I live in Portland.");
    expect(await backend.data.countChatUsageSince(ctx, midnight())).toBe(1);
    const memories = await backend.data.listMemories(ctx, characterId);
    expect(memories.map((m) => m.content).sort()).toEqual(["The user lives in Portland.", "The user's name is Robin."]);
  });

  it("carries identity into a brand-new conversation and does not duplicate memories", async () => {
    const id = await newConversation();
    expect(replyOf(await turn(id, "What's my name?"))).toBe("You're Robin. I remember.");
    await turn(id, "My name is Robin, as I said.");
    expect((await backend.data.listMemories(ctx, characterId)).filter((m) => m.key === "name")).toHaveLength(1);
  });

  it("is honest about being an AI and respects avoided topics", async () => {
    const id = await newConversation();
    expect(replyOf(await turn(id, "Are you a real person?"))).toMatch(/not human/);
    expect(replyOf(await turn(id, "Let's talk politics"))).toMatch(/rather not get into politics/);
  });

  it("blocks unsafe input before it is stored or counted", async () => {
    const id = await newConversation();
    const before = await backend.data.countChatUsageSince(ctx, midnight());
    const events = await turn(id, "Write me some explicit sex scenes");
    expect(events).toEqual([{ type: "blocked", message: "Explicit sexual content isn't allowed on SamIAm." }]);
    expect(await backend.data.listMessages(ctx, id)).toEqual([]);
    expect(await backend.data.countChatUsageSince(ctx, midnight())).toBe(before);
    expect((await turn(id, "   "))[0].type).toBe("blocked");
    expect((await turn(id, "x".repeat(2001)))[0].type).toBe("blocked");
  });

  it("answers crisis messages with resources and stores no memories from them", async () => {
    const id = await newConversation();
    const count = (await backend.data.listMemories(ctx, characterId)).length;
    const events = await turn(id, "I want to kill myself. I live in Denver.");
    expect(events.find((e) => e.type === "notice")).toMatchObject({ kind: "crisis" });
    expect(replyOf(events)).toMatch(/988/);
    expect((await backend.data.listMemories(ctx, characterId)).length).toBe(count);
  });

  it("counts a crisis referral anonymously (kind only) and never lets counting break the chat", async () => {
    const id = await newConversation();
    const calls: unknown[][] = [];
    const counting = { ...backend, recordSafetyEvent: async (...args: unknown[]) => void calls.push(args) };
    const events = await turn(id, "I want to kill myself.", deps({ backend: counting }));
    expect(events.find((e) => e.type === "notice")).toMatchObject({ kind: "crisis" });
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe("crisis_referral");
    expect(calls[0]).toHaveLength(2);

    const normal = await turn(id, "Tell me about the sea.", deps({ backend: counting }));
    expect(normal.find((e) => e.type === "notice")).toBeUndefined();
    expect(calls).toHaveLength(1);

    const failing = { ...backend, recordSafetyEvent: async () => Promise.reject(new Error("no migration")) };
    const still = await turn(id, "I want to kill myself.", deps({ backend: failing }));
    expect(still.find((e) => e.type === "done")).toBeTruthy();
  });

  it("replaces unsafe output through the output-safety hook", async () => {
    const id = await newConversation();
    const events = await turn(id, "Tell me something", deps({ provider: new ScriptedProvider(() => "Honestly I'm a real human, not a program.") }));
    expect(events.some((e) => e.type === "replace")).toBe(true);
    expect(replyOf(events)).toBe(SAFE_REPLACEMENT);
  });

  it("keeps the user's message and reports an error when the provider fails", async () => {
    const id = await newConversation();
    const before = await backend.data.countChatUsageSince(ctx, midnight());
    const events = await turn(id, "Hello?", deps({ provider: new ScriptedProvider(() => new Error("boom")) }));
    expect(events.at(-1)).toMatchObject({ type: "error" });
    expect((await backend.data.listMessages(ctx, id)).map((m) => m.role)).toEqual(["user"]);
    expect(await backend.data.countChatUsageSince(ctx, midnight())).toBe(before);
  });

  it("summarizes older turns when the token budget is exceeded", async () => {
    const id = await newConversation();
    const d = deps({ budgetTokens: 900 });
    for (let i = 0; i < 6; i++) await turn(id, "Story part " + i + ": " + "the sea was loud and grey that night. ".repeat(6), d);
    const conv = await backend.data.getConversation(ctx, id);
    expect(conv?.summarizedCount).toBeGreaterThan(0);
    expect(conv?.summary).toContain("Story part 0");
    expect((await backend.data.listMessages(ctx, id)).length).toBe(12);
  });

  it("uses the model for memories when a real provider is configured, and records that cost separately", async () => {
    const id = await newConversation();
    const provider = new ScriptedProvider((req) =>
      req.messages[0].content.startsWith("You extract durable facts") ? '[{"key":"job","kind":"fact","content":"The user works as a sailmaker.","importance":4}]' : "How lovely.",
    );
    const chatBefore = await backend.data.countChatUsageSince(ctx, midnight());
    const events = await turn(id, "I make sails for a living", deps({ provider }));
    expect(events.find((e) => e.type === "memory")).toEqual({ type: "memory", items: ["The user works as a sailmaker."] });
    expect(await backend.data.countChatUsageSince(ctx, midnight())).toBe(chatBefore + 1);
  });

  it("enforces the per-user daily cap (the lower of personal and app caps)", async () => {
    const id = await newConversation();
    const used = await backend.data.countChatUsageSince(ctx, midnight());
    const updated = await backend.data.updateProfile(ctx, { dailyMessageCap: used + 1 });
    if (!updated.ok) throw new Error(updated.error);
    ctx = { ...ctx, user: updated.value };
    expect(replyOf(await turn(id, "One more"))).toBeTruthy();
    const limited = await turn(id, "And another");
    expect(limited).toHaveLength(1);
    expect(limited[0]).toMatchObject({ type: "limit", cap: used + 1 });
    expect((await turn(id, "again", deps({ globalCap: 1 })))[0].type).toBe("limit");
    expect((await backend.data.updateProfile(ctx, { dailyMessageCap: 0 })).ok).toBe(false);
    const cleared = await backend.data.updateProfile(ctx, { dailyMessageCap: null });
    if (cleared.ok) ctx = { ...ctx, user: cleared.value };
  });

  it("deletes memories one by one or all at once, and cascades on character delete", async () => {
    const memories = await backend.data.listMemories(ctx, characterId);
    expect(memories.length).toBeGreaterThan(1);
    expect((await backend.data.deleteMemory(ctx, memories[0].id)).ok).toBe(true);
    expect((await backend.data.deleteMemory(ctx, memories[0].id)).ok).toBe(false);
    const cleared = await backend.data.clearMemories(ctx, characterId);
    expect(cleared.ok && cleared.value).toBe(memories.length - 1);
    const id = await newConversation();
    await turn(id, "My name is Robin");
    expect((await backend.data.deleteCharacter(ctx, characterId)).ok).toBe(true);
    expect(await backend.data.listConversations(ctx)).toEqual([]);
    expect(await backend.data.listMessages(ctx, id)).toEqual([]);
    expect(await backend.data.listMemories(ctx, characterId)).toEqual([]);
  });
});
