import { estimateCostMicros, estimateMessagesTokens, estimateTokens, type ChatModelProvider, type ChatUsage } from "@samiam/ai-engine";
import {
  CRISIS_RESOURCES_TEXT,
  MINOR_NOTICE_TEXT,
  SAFE_REPLACEMENT,
  buildChatSystemPrompt,
  checkUserMessage,
  type OutputSafetyHook,
} from "@samiam/character-engine";
import { assembleContext, rankMemories, type ContextTurn, type MemoryCandidate, type MemoryExtractor, type Summarizer } from "@samiam/memory-engine";
import { MAX_CHAT_MESSAGE, MAX_MEMORIES_PER_CHARACTER, type ChatMessageRecord, type MemoryItem } from "@samiam/shared";
import { getPlan, type Plan } from "@samiam/payments";
import { checkMonthlyBudget, startOfNextUtcMonth, startOfUtcMonth } from "./budget";
import type { AuthedContext, Backend } from "./backend/types";

export interface TurnHelpers {
  extractor: MemoryExtractor;
  summarizer: Summarizer;
  /** Tokens spent by the helpers during this turn (0 for heuristics). */
  usage(): ChatUsage;
}

export interface ChatDeps {
  backend: Backend;
  provider: ChatModelProvider;
  helpers: () => TurnHelpers;
  outputSafety: OutputSafetyHook;
  budgetTokens: number;
  globalCap: number;
  /** Global monthly AI budget in USD; applies only to real (non-stand-in) providers. */
  monthlyBudgetUsd: number;
  now?: () => Date;
}

export type ChatEvent =
  | { type: "accepted"; message: ChatMessageRecord; used: number; cap: number }
  | { type: "notice"; kind: "crisis" | "minor"; message: string }
  | { type: "delta"; text: string }
  | { type: "replace"; text: string }
  | { type: "done"; message: ChatMessageRecord }
  | { type: "memory"; items: string[] }
  | { type: "blocked"; message: string }
  | { type: "limit"; message: string; used: number; cap: number }
  | { type: "budget"; message: string }
  | { type: "error"; message: string };

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function utcMidnight(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Daily reply cap: the plan's allowance, lowered by the env ceiling and by the user's own limit from Settings. */
export function capFor(ctx: AuthedContext, globalCap: number, plan: Plan): number {
  const base = Math.min(plan.limits.messagesPerDay, globalCap);
  return ctx.user.dailyMessageCap ? Math.min(ctx.user.dailyMessageCap, base) : base;
}

const monthDay = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

/** Saves new memories: skips duplicates, replaces keyed slots, and keeps at most MAX_MEMORIES_PER_CHARACTER. */
export async function rememberFacts(
  ctx: AuthedContext,
  backend: Backend,
  characterId: string,
  conversationId: string,
  candidates: MemoryCandidate[],
  existing: MemoryItem[],
): Promise<string[]> {
  const saved: string[] = [];
  const seen = new Set(existing.map((m) => normalize(m.content)));
  for (const c of candidates) {
    if (seen.has(normalize(c.content))) continue;
    const result = await backend.data.saveMemory(ctx, { characterId, conversationId, kind: c.kind, key: c.key, content: c.content, importance: c.importance });
    if (result.ok) {
      saved.push(result.value.content);
      seen.add(normalize(c.content));
    }
  }
  if (saved.length) {
    const all = await backend.data.listMemories(ctx, characterId);
    if (all.length > MAX_MEMORIES_PER_CHARACTER) {
      const drop = [...all]
        .filter((m) => m.key !== "name")
        .sort((a, b) => a.importance - b.importance || a.createdAt.localeCompare(b.createdAt))
        .slice(0, all.length - MAX_MEMORIES_PER_CHARACTER);
      for (const m of drop) await backend.data.deleteMemory(ctx, m.id);
    }
  }
  return saved;
}

/**
 * One chat turn: input safety, daily cap, persist the user message, build context (memories + summary +
 * recent turns within the token budget), stream the reply through the output-safety hook, persist it,
 * record usage, then extract memories. Yields NDJSON-friendly events.
 */
export async function* runChatTurn(ctx: AuthedContext, conversationId: string, rawText: unknown, deps: ChatDeps): AsyncGenerator<ChatEvent> {
  const data = deps.backend.data;
  const text = typeof rawText === "string" ? rawText.trim() : "";
  if (!text) {
    yield { type: "blocked", message: "Type a message first." };
    return;
  }
  if (text.length > MAX_CHAT_MESSAGE) {
    yield { type: "blocked", message: "Messages can be up to " + MAX_CHAT_MESSAGE.toLocaleString("en-US") + " characters." };
    return;
  }
  const conversation = await data.getConversation(ctx, conversationId);
  if (!conversation) {
    yield { type: "error", message: "That conversation no longer exists." };
    return;
  }
  const character = await data.getCharacter(ctx, conversation.characterId);
  if (!character) {
    yield { type: "error", message: "That character no longer exists." };
    return;
  }

  const check = checkUserMessage(text, character.name);
  if (check.action === "block") {
    yield { type: "blocked", message: check.message };
    return;
  }

  const now = (deps.now ?? (() => new Date()))();
  const plan = getPlan(await data.getPlan(ctx).catch(() => "free"));
  const cap = capFor(ctx, deps.globalCap, plan);
  const used = await data.countChatUsageSince(ctx, utcMidnight(now));
  if (used >= cap) {
    const personal = ctx.user.dailyMessageCap !== null && ctx.user.dailyMessageCap === cap;
    yield {
      type: "limit",
      used,
      cap,
      message: personal
        ? "You've reached today's limit of " + cap + " messages (your personal limit). It resets at midnight UTC. You can change it in Settings."
        : "You've reached today's " + plan.name + " plan limit of " + cap + " messages. It resets at midnight UTC." +
          (plan.id === "pro" ? "" : " See Plans for a bigger daily allowance."),
    };
    return;
  }

  // Global monthly AI budget: checked before any real provider call (reply, summary or memory extraction).
  // Never falls back to the stand-in, which would pretend to be the AI.
  if (!deps.provider.isStandIn) {
    const budget = await checkMonthlyBudget(() => data.monthlyAiSpendUsd(ctx, startOfUtcMonth(now)), deps.monthlyBudgetUsd, now);
    if (!budget.allowed) {
      yield { type: "budget", message: budget.message };
      return;
    }
    // Per-user monthly AI allowance for the plan (protects gross margin). If it can't be read (for example
    // migration 0007 not run yet) the global cap above still protects spend, so the turn goes ahead.
    const mine = await data.userMonthlyAiSpendUsd(ctx, startOfUtcMonth(now)).catch(() => null);
    if (mine !== null && mine >= plan.limits.monthlyAiBudgetUsd) {
      yield {
        type: "limit",
        used,
        cap,
        message:
          "You've used this month's AI allowance on the " + plan.name + " plan. It resets on " + monthDay(startOfNextUtcMonth(now)) + "." +
          (plan.id === "pro" ? "" : " See Plans for a bigger allowance."),
      };
      return;
    }
  }

  const userMessage = await data.appendMessage(ctx, conversation.id, { role: "user", content: text });
  if (!userMessage.ok) {
    yield { type: "error", message: userMessage.error };
    return;
  }
  yield { type: "accepted", message: userMessage.value, used: used + 1, cap };
  const crisis = check.action === "crisis";
  const minor = check.action === "minor";
  if (crisis) {
    // Anonymous daily count for legally required reporting (D-059): only the kind is recorded, never who or what.
    void deps.backend.recordSafetyEvent?.("crisis_referral", ctx.tokens).catch(() => undefined);
    yield { type: "notice", kind: "crisis", message: CRISIS_RESOURCES_TEXT };
  }
  if (minor) yield { type: "notice", kind: "minor", message: MINOR_NOTICE_TEXT };

  const helpers = deps.helpers();
  const memories = await data.listMemories(ctx, character.id);
  const relevant = rankMemories(memories, text, 8).map((m) => m.content);
  const all = await data.listMessages(ctx, conversation.id);
  let summary = conversation.summary;
  let summarizedCount = Math.min(conversation.summarizedCount, all.length);
  const turns = (from: number): ContextTurn[] => all.slice(from).map((m) => ({ role: m.role, content: m.content }));
  const system = () => buildChatSystemPrompt({ character, memories: relevant, summary, flags: { crisis, minor } });

  let context = assembleContext({ system: system(), history: turns(summarizedCount), budgetTokens: deps.budgetTokens });
  if (context.overflow.length) {
    try {
      summary = await helpers.summarizer.summarize(summary, context.overflow, character.name);
      summarizedCount += context.overflow.length;
      await data.updateConversationSummary(ctx, conversation.id, summary, summarizedCount);
    } catch {
      // Keep going with the recent turns only.
    }
    context = assembleContext({ system: system(), history: turns(summarizedCount), budgetTokens: deps.budgetTokens * 10 });
  }

  let reply = "";
  let usage: ChatUsage | null = null;
  let model = deps.provider.model;
  let replaced = false;
  try {
    for await (const event of deps.provider.stream({ messages: context.messages, maxOutputTokens: 400 })) {
      if (event.type === "delta") {
        reply += event.text;
        if (deps.outputSafety(reply)) {
          replaced = true;
          reply = SAFE_REPLACEMENT;
          yield { type: "replace", text: reply };
          break;
        }
        yield { type: "delta", text: event.text };
      } else {
        usage = event.usage;
        model = event.model;
      }
    }
  } catch {
    yield { type: "error", message: "The AI service didn't respond. Your message was saved; please try again." };
    return;
  }
  if (!reply.trim()) {
    reply = "I'm not sure what to say to that. Could you put it another way?";
    yield { type: "replace", text: reply };
  }
  usage ??= { inputTokens: estimateMessagesTokens(context.messages), outputTokens: replaced ? 0 : estimateTokens(reply) };
  const costMicros = estimateCostMicros(usage, deps.provider.pricing);
  const saved = await data.appendMessage(ctx, conversation.id, {
    role: "assistant",
    content: reply,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    costMicros,
  });
  if (!saved.ok) {
    yield { type: "error", message: saved.error };
    return;
  }
  await data.recordUsage(ctx, {
    kind: "chat",
    conversationId: conversation.id,
    messageId: saved.value.id,
    provider: deps.provider.id,
    model,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    costMicros,
  });
  yield { type: "done", message: saved.value };

  // Don't build memories from crisis or under-18 messages.
  if (check.action === "allow") {
    const candidates = await helpers.extractor
      .extract({ userMessage: text, assistantReply: reply, known: memories.map((m) => m.content) })
      .catch(() => []);
    const items = await rememberFacts(ctx, deps.backend, character.id, conversation.id, candidates, memories);
    if (items.length) yield { type: "memory", items };
  }

  const extra = helpers.usage();
  if (extra.inputTokens + extra.outputTokens > 0) {
    await data.recordUsage(ctx, {
      kind: "memory",
      conversationId: conversation.id,
      messageId: saved.value.id,
      provider: deps.provider.id,
      model,
      inputTokens: extra.inputTokens,
      outputTokens: extra.outputTokens,
      costMicros: estimateCostMicros(extra, deps.provider.pricing),
    });
  }
}
