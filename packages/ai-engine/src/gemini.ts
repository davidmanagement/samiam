import { ProviderError, type ChatModelProvider, type ChatRequest, type ChatStreamEvent, type ChatUsage, type FetchLike, type ModelPricing } from "./types";
import { collectStream, estimateMessagesTokens, estimateTokens, KNOWN_PRICING, readSseData } from "./util";

export const GEMINI_DEFAULT_MODEL = "gemini-2.5-flash-lite";

export interface GeminiOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  fetch?: FetchLike;
  pricing?: ModelPricing;
}

interface GeminiChunk {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  promptFeedback?: { blockReason?: string };
  error?: unknown;
}

/** Google Gemini streamGenerateContent (server-sent events). The key goes in a header, never the URL. */
export class GeminiChatProvider implements ChatModelProvider {
  readonly id = "gemini";
  readonly isStandIn = false;
  readonly model: string;
  readonly pricing: ModelPricing;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: GeminiOptions) {
    if (!options.apiKey) throw new ProviderError("Gemini API key is missing.");
    this.apiKey = options.apiKey;
    this.model = options.model || GEMINI_DEFAULT_MODEL;
    this.baseUrl = (options.baseUrl || "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, "");
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
    this.pricing = options.pricing ?? KNOWN_PRICING[this.model] ?? KNOWN_PRICING[GEMINI_DEFAULT_MODEL];
  }

  static toBody(request: ChatRequest) {
    const system = request.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const contents = request.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
    return {
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents,
      generationConfig: { maxOutputTokens: request.maxOutputTokens ?? 400, temperature: request.temperature ?? 0.8 },
    };
  }

  async *stream(request: ChatRequest): AsyncGenerator<ChatStreamEvent> {
    let response: Response;
    try {
      response = await this.fetchImpl(this.baseUrl + "/models/" + encodeURIComponent(this.model) + ":streamGenerateContent?alt=sse", {
        method: "POST",
        headers: { "x-goog-api-key": this.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(GeminiChatProvider.toBody(request)),
        signal: request.signal,
      });
    } catch {
      throw new ProviderError("Could not reach Gemini.");
    }
    if (!response.ok || !response.body) throw new ProviderError("Gemini request failed (HTTP " + response.status + ").", response.status);
    let usage: ChatUsage | null = null;
    let text = "";
    for await (const data of readSseData(response.body)) {
      let json: GeminiChunk;
      try {
        json = JSON.parse(data);
      } catch {
        continue;
      }
      if (json.error) throw new ProviderError("Gemini returned an error while streaming.");
      if (json.promptFeedback?.blockReason) throw new ProviderError("Gemini declined the request (" + json.promptFeedback.blockReason + ").");
      for (const part of json.candidates?.[0]?.content?.parts ?? []) {
        if (part.text) {
          text += part.text;
          yield { type: "delta", text: part.text };
        }
      }
      if (json.usageMetadata) {
        usage = { inputTokens: json.usageMetadata.promptTokenCount ?? 0, outputTokens: json.usageMetadata.candidatesTokenCount ?? 0 };
      }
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
