import { GEMINI_DEFAULT_MODEL, GeminiChatProvider } from "./gemini";
import { OPENAI_DEFAULT_MODEL, OpenAIChatProvider } from "./openai";
import { StandInChatProvider } from "./standin";
import type { ChatModelProvider, FetchLike } from "./types";
import { KNOWN_PRICING, pricingFor } from "./util";

export type ProviderChoice = "standin" | "openai" | "gemini";

type Env = Record<string, string | undefined>;

/**
 * Which provider the env selects. SAMIAM_AI_PROVIDER (or the older AI_PROVIDER) wins; otherwise the first key
 * present (OpenAI, then Gemini); otherwise the free stand-in.
 */
export function resolveProviderChoice(env: Env): ProviderChoice {
  const explicit = (env.SAMIAM_AI_PROVIDER || env.AI_PROVIDER || "").trim().toLowerCase();
  if (explicit === "openai" || explicit === "gemini" || explicit === "standin") return explicit;
  if (explicit) throw new Error("AI_PROVIDER must be openai, gemini or standin.");
  if (env.OPENAI_API_KEY) return "openai";
  if (env.GEMINI_API_KEY) return "gemini";
  return "standin";
}

export function createChatProviderFromEnv(env: Env, options: { fetch?: FetchLike; standInDelayMs?: number } = {}): ChatModelProvider {
  const choice = resolveProviderChoice(env);
  if (choice === "openai") {
    if (!env.OPENAI_API_KEY) throw new Error("AI_PROVIDER=openai needs OPENAI_API_KEY.");
    const model = env.OPENAI_MODEL || OPENAI_DEFAULT_MODEL;
    return new OpenAIChatProvider({
      apiKey: env.OPENAI_API_KEY,
      model,
      fetch: options.fetch,
      pricing: pricingFor(model, KNOWN_PRICING[OPENAI_DEFAULT_MODEL], env),
      reasoningEffort: env.OPENAI_REASONING_EFFORT,
    });
  }
  if (choice === "gemini") {
    if (!env.GEMINI_API_KEY) throw new Error("AI_PROVIDER=gemini needs GEMINI_API_KEY.");
    const model = env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL;
    return new GeminiChatProvider({ apiKey: env.GEMINI_API_KEY, model, fetch: options.fetch, pricing: pricingFor(model, KNOWN_PRICING[GEMINI_DEFAULT_MODEL], env) });
  }
  return new StandInChatProvider(options.standInDelayMs);
}
