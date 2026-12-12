import { ProviderError, type ChatModelProvider, type ChatRequest, type ChatStreamEvent, type ChatUsage, type FetchLike, type ModelPricing } from "./types";
import { collectStream, estimateMessagesTokens, estimateTokens, KNOWN_PRICING, readSseData } from "./util";

/** OpenAI's most efficient current model (checked on OpenAI's pricing page, Dec 12, 2026). Override with OPENAI_MODEL. */
export const OPENAI_DEFAULT_MODEL = "gpt-6-luna";

/** Reasoning models (gpt-5+, gpt-6+, o-series) take reasoning_effort and reject a custom temperature. */
export function isReasoningModel(model: string): boolean {
  return /^(gpt-[5-9]|gpt-\d{2,}|o\d)/i.test(model);
}

export type ReasoningEffort = "none" | "minimal" | "low" | "medium" | "high";
const EFFORTS = new Set<ReasoningEffort>(["none", "minimal", "low", "medium", "high"]);

export interface OpenAIOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  fetch?: FetchLike;
  pricing?: ModelPricing;
  /** For reasoning models. Default "none": fastest, cheapest replies (thinking tokens are billed as output). */
  reasoningEffort?: string;
}

/** OpenAI Chat Completions with streaming (server-sent events). */
export class OpenAIChatProvider implements ChatModelProvider {
  readonly id = "openai";
  readonly isStandIn = false;
  readonly model: string;
  readonly pricing: ModelPricing;
  readonly reasoningEffort: ReasoningEffort;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: OpenAIOptions) {
    if (!options.apiKey) throw new ProviderError("OpenAI API key is missing.");
    this.apiKey = options.apiKey;
    this.model = options.model || OPENAI_DEFAULT_MODEL;
    this.baseUrl = (options.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
    this.pricing = options.pricing ?? KNOWN_PRICING[this.model] ?? KNOWN_PRICING[OPENAI_DEFAULT_MODEL];
    const effort = (options.reasoningEffort ?? "").trim().toLowerCase() as ReasoningEffort;
    this.reasoningEffort = EFFORTS.has(effort) ? effort : "none";
  }

  /** Request body. `compat` drops the optional tuning fields, for a retry when the API rejects one of them. */
  body(request: ChatRequest, compat = false): Record<string, unknown> {
    const body: Record<string, unknown> = {
      model: this.model,
      messages: request.messages,
      stream: true,
      stream_options: { include_usage: true },
      max_completion_tokens: request.maxOutputTokens ?? 400,
    };
    if (compat) return body;
    if (isReasoningModel(this.model)) body.reasoning_effort = this.reasoningEffort;
    else body.temperature = request.temperature ?? 0.8;
    return body;
  }

  private async post(request: ChatRequest, compat: boolean): Promise<Response> {
    try {
      return await this.fetchImpl(this.baseUrl + "/chat/completions", {
        method: "POST",
        headers: { Authorization: "Bearer " + this.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(this.body(request, compat)),
        signal: request.signal,
      });
    } catch {
      throw new ProviderError("Could not reach OpenAI.");
    }
  }

  async *stream(request: ChatRequest): AsyncGenerator<ChatStreamEvent> {
    let response = await this.post(request, false);
    // A 400 can mean this model doesn't accept reasoning_effort or temperature: retry once without them.
    if (response.status === 400) response = await this.post(request, true);
    if (!response.ok || !response.body) throw new ProviderError("OpenAI request failed (HTTP " + response.status + ").", response.status);
    let usage: ChatUsage | null = null;
    let text = "";
    for await (const data of readSseData(response.body)) {
      if (data === "[DONE]") break;
      let json: { choices?: { delta?: { content?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } | null; error?: unknown };
      try {
        json = JSON.parse(data);
      } catch {
        continue;
      }
      if (json.error) throw new ProviderError("OpenAI returned an error while streaming.");
      const delta = json.choices?.[0]?.delta?.content;
      if (delta) {
        text += delta;
        yield { type: "delta", text: delta };
      }
      if (json.usage) usage = { inputTokens: json.usage.prompt_tokens ?? 0, outputTokens: json.usage.completion_tokens ?? 0 };
    }
    yield {
      type: "done",
      usage: usage ?? { inputTokens: estimateMessagesTokens(request.messages), outputTokens: estimateTokens(text) },
      model: this.model,
    };
  }

  generate(request: ChatRequest) {
    return collectStream(this, request);
  }
}
