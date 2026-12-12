import { ProviderError, type ChatModelProvider, type ChatRequest, type ChatStreamEvent, type ChatUsage, type FetchLike, type ModelPricing } from "./types";
import { collectStream, estimateMessagesTokens, estimateTokens, KNOWN_PRICING, readSseData } from "./util";

export const OPENAI_DEFAULT_MODEL = "gpt-4.1-mini";

export interface OpenAIOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  fetch?: FetchLike;
  pricing?: ModelPricing;
}

/** OpenAI Chat Completions with streaming (server-sent events). */
export class OpenAIChatProvider implements ChatModelProvider {
  readonly id = "openai";
  readonly isStandIn = false;
  readonly model: string;
  readonly pricing: ModelPricing;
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
  }

  async *stream(request: ChatRequest): AsyncGenerator<ChatStreamEvent> {
    let response: Response;
    try {
      response = await this.fetchImpl(this.baseUrl + "/chat/completions", {
        method: "POST",
        headers: { Authorization: "Bearer " + this.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.model,
          messages: request.messages,
          stream: true,
          stream_options: { include_usage: true },
          max_completion_tokens: request.maxOutputTokens ?? 400,
          temperature: request.temperature ?? 0.8,
        }),
        signal: request.signal,
      });
    } catch {
      throw new ProviderError("Could not reach OpenAI.");
    }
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
