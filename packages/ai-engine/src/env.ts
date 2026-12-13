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

/**
 * Optional OpenAI-compatible endpoint (D-043), e.g. https://api.groq.com/openai/v1. Only a plain https URL is used;
 * anything else is ignored so a typo can't send chats to an unexpected place. Empty = OpenAI itself.
 */
export function openAiBaseUrl(raw: string | undefined): string | undefined {
  const value = (raw ?? "").trim();
  if (!value) return undefined;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password) return undefined;
    return u.toString().replace(/\/$/, "");
  } catch {
    return undefined;
  }
}

export function createChatProviderFromEnv(env: Env, options: { fetch?: FetchLike; standInDelayMs?: number } = {}): ChatModelProvider {
  const choice = resolveProviderChoice(env);
  if (choice === "openai") {
    if (!env.OPENAI_API_KEY) throw new Error("AI_PROVIDER=openai needs OPENAI_API_KEY.");
    const model = env.OPENAI_MODEL || OPENAI_DEFAULT_MODEL;
    return new OpenAIChatProvider({
      apiKey: env.OPENAI_API_KEY,
      model,
      baseUrl: openAiBaseUrl(env.OPENAI_BASE_URL),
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
