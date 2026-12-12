export type ChatRole = "system" | "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  maxOutputTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
}

export interface ChatUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface ChatResponse {
  content: string;
  usage: ChatUsage;
  provider: string;
  model: string;
}

export type ChatStreamEvent = { type: "delta"; text: string } | { type: "done"; usage: ChatUsage; model: string };

/** USD per 1M tokens. */
export interface ModelPricing {
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
}

/** Any LLM vendor implements this. Streaming is the primary path; generate() collects a stream. */
export interface ChatModelProvider {
  readonly id: string;
  readonly model: string;
  readonly pricing: ModelPricing;
  /** True for the free, deterministic stand-in (no real model behind it). */
  readonly isStandIn: boolean;
  stream(request: ChatRequest): AsyncIterable<ChatStreamEvent>;
  generate(request: ChatRequest): Promise<ChatResponse>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Errors never include the API key or the request body. */
export class ProviderError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "ProviderError";
  }
}
