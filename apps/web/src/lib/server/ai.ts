import { createChatProviderFromEnv, type ChatModelProvider, type ChatUsage } from "@samiam/ai-engine";
import { defaultOutputSafety } from "@samiam/character-engine";
import { HeuristicMemoryExtractor, HeuristicSummarizer, ModelMemoryExtractor, ModelSummarizer, type CompleteFn } from "@samiam/memory-engine";
import { DEFAULT_DAILY_MESSAGE_CAP, MAX_DAILY_MESSAGE_CAP, type AppUser } from "@samiam/shared";
import { monthlyAiBudgetUsd } from "./budget";
import type { ChatDeps, TurnHelpers } from "./chat";

type Env = Record<string, string | undefined>;

function intFromEnv(value: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

/** App-wide daily reply cap per user (protects future API costs). Users can choose a lower one in Settings. */
export const globalDailyCap = (env: Env = process.env) => intFromEnv(env.SAMIAM_DAILY_MESSAGE_CAP, DEFAULT_DAILY_MESSAGE_CAP, 1, MAX_DAILY_MESSAGE_CAP);

export const contextBudgetTokens = (env: Env = process.env) => intFromEnv(env.SAMIAM_CONTEXT_BUDGET_TOKENS, 3000, 200, 100000);

export function effectiveDailyCap(user: Pick<AppUser, "dailyMessageCap">, globalCap: number): number {
  return user.dailyMessageCap ? Math.min(user.dailyMessageCap, globalCap) : globalCap;
}

export function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

let provider: ChatModelProvider | null = null;

/** The env-selected chat provider: OpenAI or Gemini when a key is set, otherwise the free stand-in. */
export function getChatProvider(): ChatModelProvider {
  provider ??= createChatProviderFromEnv(process.env, { standInDelayMs: intFromEnv(process.env.SAMIAM_STANDIN_DELAY_MS, 12, 0, 1000) });
  return provider;
}

/** Memory extraction and summaries use the same provider when it is a real model, and free heuristics otherwise. */
export function makeTurnHelpers(chat: ChatModelProvider): () => TurnHelpers {
  return () => {
    const usage: ChatUsage = { inputTokens: 0, outputTokens: 0 };
    if (chat.isStandIn) {
      return { extractor: new HeuristicMemoryExtractor(), summarizer: new HeuristicSummarizer(), usage: () => usage };
    }
    const complete: CompleteFn = async (system, user) => {
      const r = await chat.generate({ messages: [{ role: "system", content: system }, { role: "user", content: user }], maxOutputTokens: 300, temperature: 0 });
      usage.inputTokens += r.usage.inputTokens;
      usage.outputTokens += r.usage.outputTokens;
      return r.content;
    };
    return { extractor: new ModelMemoryExtractor(complete), summarizer: new ModelSummarizer(complete), usage: () => usage };
  };
}

export function getChatDeps(): Omit<ChatDeps, "backend"> {
  const chat = getChatProvider();
  return {
    provider: chat,
    helpers: makeTurnHelpers(chat),
    outputSafety: defaultOutputSafety,
    budgetTokens: contextBudgetTokens(),
    globalCap: globalDailyCap(),
    monthlyBudgetUsd: monthlyAiBudgetUsd(),
  };
}
