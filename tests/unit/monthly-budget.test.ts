import { StandInChatProvider, type ChatModelProvider, type ChatStreamEvent } from "@samiam/ai-engine";
import { defaultCharacterInput, defaultOutputSafety } from "@samiam/character-engine";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { makeTurnHelpers } from "../../apps/web/src/lib/server/ai";
import { createLocalBackend } from "../../apps/web/src/lib/server/backend/local";
import type { AuthedContext, Backend } from "../../apps/web/src/lib/server/backend/types";
import {
  BUDGET_UNAVAILABLE_MESSAGE,
  budgetReachedMessage,
  checkMonthlyBudget,
  monthlyAiBudgetUsd,
  startOfNextUtcMonth,
  startOfUtcMonth,
  usageRowCostMicros,
} from "../../apps/web/src/lib/server/budget";
import { runChatTurn, type ChatDeps, type ChatEvent } from "../../apps/web/src/lib/server/chat";

describe("monthly AI budget settings", () => {
  it("defaults to $10 and reads SAMIAM_MONTHLY_AI_BUDGET_USD", () => {
    expect(monthlyAiBudgetUsd({})).toBe(10);
    expect(monthlyAiBudgetUsd({ SAMIAM_MONTHLY_AI_BUDGET_USD: "" })).toBe(10);
    expect(monthlyAiBudgetUsd({ SAMIAM_MONTHLY_AI_BUDGET_USD: "25" })).toBe(25);
    expect(monthlyAiBudgetUsd({ SAMIAM_MONTHLY_AI_BUDGET_USD: "2.5" })).toBe(2.5);
    expect(monthlyAiBudgetUsd({ SAMIAM_MONTHLY_AI_BUDGET_USD: "0" })).toBe(0);
    expect(monthlyAiBudgetUsd({ SAMIAM_MONTHLY_AI_BUDGET_USD: "-1" })).toBe(10);
    expect(monthlyAiBudgetUsd({ SAMIAM_MONTHLY_AI_BUDGET_USD: "lots" })).toBe(10);
  });

  it("uses UTC calendar months, including year rollover", () => {
    expect(startOfUtcMonth(new Date("2026-12-31T23:59:59Z")).toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(startOfNextUtcMonth(new Date("2026-12-15T00:00:00Z")).toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(budgetReachedMessage(new Date("2026-12-15T00:00:00Z"))).toBe(
      "SamIAm has reached its AI budget for this month, so characters are resting until January 1, 2027.",
    );
  });

  it("estimates a row's cost: stored cost first, free providers zero, otherwise tokens x list price", () => {
    expect(usageRowCostMicros({ provider: "gemini", model: "gemini-2.5-flash-lite", inputTokens: 0, outputTokens: 0, costMicros: 230 })).toBe(230);
    expect(usageRowCostMicros({ provider: "standin", model: "standin-1", inputTokens: 1500, outputTokens: 200, costMicros: 0 })).toBe(0);
    expect(usageRowCostMicros({ provider: "gemini", model: "gemini-2.5-flash-lite", inputTokens: 1500, outputTokens: 200, costMicros: 0 })).toBe(230);
    expect(usageRowCostMicros({ provider: "openai", model: "gpt-4o-mini", inputTokens: 1000, outputTokens: 100, costMicros: 0 })).toBe(210);
    expect(usageRowCostMicros({ provider: "openai", model: "unknown-model", inputTokens: 1000, outputTokens: 100, costMicros: 0 })).toBe(560);
  });

  it("allows under budget, blocks at and over budget, and fails closed when spend is unknown", async () => {
    const now = new Date("2026-12-12T12:00:00Z");
    expect(await checkMonthlyBudget(async () => 9.99, 10, now)).toEqual({ allowed: true });
    expect(await checkMonthlyBudget(async () => 10, 10, now)).toEqual({ allowed: false, message: budgetReachedMessage(now) });
    expect(await checkMonthlyBudget(async () => 10.5, 10, now)).toEqual({ allowed: false, message: budgetReachedMessage(now) });
    expect(await checkMonthlyBudget(async () => 0, 0, now)).toMatchObject({ allowed: false });
    expect(
      await checkMonthlyBudget(async () => {
        throw new Error("db down");
      }, 10, now),
    ).toEqual({ allowed: false, message: BUDGET_UNAVAILABLE_MESSAGE });
  });
});

/** Counts calls so tests can prove the provider was or wasn't called. */
class CountingProvider implements ChatModelProvider {
  readonly id = "gemini";
  readonly model = "gemini-2.5-flash-lite";
  readonly pricing = { inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.4 };
  readonly isStandIn = false;
  calls = 0;
  async *stream(): AsyncGenerator<ChatStreamEvent> {
    this.calls++;
    yield { type: "delta", text: "Hello from the real model." };
    yield { type: "done", usage: { inputTokens: 1000, outputTokens: 100 }, model: this.model };
  }
  async generate() {
    this.calls++;
    return { content: "[]", usage: { inputTokens: 100, outputTokens: 10 }, provider: this.id, model: this.model };
  }
}

describe("monthly AI budget in chat turns (local backend)", () => {
  const file = path.join(mkdtempSync(path.join(os.tmpdir(), "samiam-budget-")), "db.json");
  const backend: Backend = createLocalBackend(file);
  let alice: AuthedContext;
  let bob: AuthedContext;
  let aliceConv: string;
  let bobConv: string;

  async function signUp(email: string): Promise<AuthedContext> {
    const up = await backend.auth.signUp({ email, password: "correct horse", displayName: email.split("@")[0] });
    if (!up.ok || up.value.status !== "signed-in") throw new Error("signup failed");
    const user = await backend.auth.getUser(up.value.tokens);
    return { user: user!, tokens: up.value.tokens };
  }

  async function conversationFor(ctx: AuthedContext): Promise<string> {
    const c = await backend.data.createCharacter(ctx, { ...defaultCharacterInput(), name: "Mara", background: "A lighthouse keeper.", fictionalConfirmed: true });
    if (!c.ok) throw new Error(c.error);
    const conv = await backend.data.createConversation(ctx, c.value.id);
    if (!conv.ok) throw new Error(conv.error);
    return conv.value.id;
  }

  function deps(provider: ChatModelProvider, overrides: Partial<ChatDeps> = {}): ChatDeps {
    return { backend, provider, helpers: makeTurnHelpers(provider), outputSafety: defaultOutputSafety, budgetTokens: 3000, globalCap: 50, monthlyBudgetUsd: 10, ...overrides };
  }

  async function turn(ctx: AuthedContext, id: string, d: ChatDeps): Promise<ChatEvent[]> {
    const out: ChatEvent[] = [];
    for await (const ev of runChatTurn(ctx, id, "Hello there", d)) out.push(ev);
    return out;
  }

  /** Adds a usage row for a user directly in the JSON store, optionally dated in the past. */
  function addUsage(ownerId: string, costMicros: number, createdAt: string, extra: Record<string, unknown> = {}) {
    const db = JSON.parse(readFileSync(file, "utf8"));
    db.usage.push({ id: "u" + db.usage.length, ownerId, kind: "chat", conversationId: "", messageId: null, provider: "gemini", model: "gemini-2.5-flash-lite", inputTokens: 1000, outputTokens: 100, costMicros, createdAt, ...extra });
    writeFileSync(file, JSON.stringify(db));
  }

  const monthStart = () => startOfUtcMonth(new Date()).toISOString();
  const spend = (ctx: AuthedContext) => backend.data.monthlyAiSpendUsd(ctx, startOfUtcMonth(new Date()));

  beforeAll(async () => {
    alice = await signUp("alice-budget@example.com");
    bob = await signUp("bob-budget@example.com");
    aliceConv = await conversationFor(alice);
    bobConv = await conversationFor(bob);
  });

  it("sums this month's usage across all users, not just the caller", async () => {
    addUsage(alice.user.id, 3_000_000, new Date().toISOString());
    addUsage(bob.user.id, 2_000_000, new Date().toISOString());
    expect(await spend(alice)).toBeCloseTo(5, 6);
    expect(await spend(bob)).toBeCloseTo(5, 6);
  });

  it("estimates rows with no stored cost from their tokens", async () => {
    addUsage(bob.user.id, 0, new Date().toISOString(), { inputTokens: 1500, outputTokens: 200 });
    expect(await spend(alice)).toBeCloseTo(5.00023, 6);
    addUsage(bob.user.id, 0, new Date().toISOString(), { provider: "standin", model: "standin-1", inputTokens: 1500, outputTokens: 200 });
    expect(await spend(alice)).toBeCloseTo(5.00023, 6);
  });

  it("under budget: calls the real provider", async () => {
    // A fresh user: alice's own usage above is already past the Free plan's per-user monthly allowance.
    const carol = await signUp("carol-budget@example.com");
    const carolConv = await conversationFor(carol);
    const p = new CountingProvider();
    const events = await turn(carol, carolConv, deps(p));
    expect(p.calls).toBeGreaterThan(0);
    expect(events.some((e) => e.type === "done")).toBe(true);
  });

  it("at budget: does not call the provider, saves nothing, and says so honestly", async () => {
    const spent = await spend(alice);
    const p = new CountingProvider();
    const before = (await backend.data.listMessages(alice, aliceConv)).length;
    const events = await turn(bob, bobConv, deps(p, { monthlyBudgetUsd: spent }));
    expect(p.calls).toBe(0);
    expect(events).toEqual([{ type: "budget", message: budgetReachedMessage(new Date()) }]);
    expect((events[0] as { message: string }).message).toMatch(/^SamIAm has reached its AI budget for this month, so characters are resting until [A-Z][a-z]+ 1, \d{4}\.$/);
    expect((await backend.data.listMessages(bob, bobConv)).length).toBe(0);
    expect((await backend.data.listMessages(alice, aliceConv)).length).toBe(before);
  });

  it("over budget: blocked for every user; the free stand-in is not affected and never substituted", async () => {
    const p = new CountingProvider();
    const events = await turn(alice, aliceConv, deps(p, { monthlyBudgetUsd: 1 }));
    expect(p.calls).toBe(0);
    expect(events[0].type).toBe("budget");
    const standIn = await turn(alice, aliceConv, deps(new StandInChatProvider(0), { monthlyBudgetUsd: 1 }));
    expect(standIn.some((e) => e.type === "done")).toBe(true);
  });

  it("if the spend can't be read, real AI pauses instead of risking the cap", async () => {
    const p = new CountingProvider();
    const broken: Backend = { ...backend, data: { ...backend.data, monthlyAiSpendUsd: async () => { throw new Error("missing function"); } } };
    const events = await turn(alice, aliceConv, deps(p, { backend: broken }));
    expect(p.calls).toBe(0);
    expect(events).toEqual([{ type: "budget", message: BUDGET_UNAVAILABLE_MESSAGE }]);
  });

  it("month rollover: last month's spend no longer counts", async () => {
    const db = JSON.parse(readFileSync(file, "utf8"));
    const lastMonth = new Date(Date.parse(monthStart()) - 1000).toISOString();
    for (const u of db.usage) u.createdAt = lastMonth;
    writeFileSync(file, JSON.stringify(db));
    expect(await spend(alice)).toBe(0);
    const p = new CountingProvider();
    const events = await turn(alice, aliceConv, deps(p, { monthlyBudgetUsd: 1 }));
    expect(p.calls).toBeGreaterThan(0);
    expect(events.some((e) => e.type === "done")).toBe(true);
  });
});
