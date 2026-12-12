import { ProviderRegistry } from "@samiam/shared";

export type ChatRole = "system" | "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  maxOutputTokens?: number;
  temperature?: number;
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

/** Any LLM vendor (OpenAI, Anthropic, xAI, Groq, local models...) implements this. */
export interface ChatModelProvider {
  readonly id: string;
  generate(request: ChatRequest): Promise<ChatResponse>;
}

/** Rough token estimate (about 4 characters per token) for budgeting before a real tokenizer is wired in. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Development-only provider: no network, no cost, deterministic.
 * Clearly marks its output so it can never be mistaken for a real model.
 */
export class EchoChatProvider implements ChatModelProvider {
  readonly id = "echo";

  async generate(request: ChatRequest): Promise<ChatResponse> {
    const lastUser = [...request.messages].reverse().find((m) => m.role === "user");
    const content = "[dev echo] " + (lastUser ? lastUser.content : "(no user message)");
    const input = request.messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
    return {
      content,
      usage: { inputTokens: input, outputTokens: estimateTokens(content) },
      provider: this.id,
      model: "echo-1",
    };
  }
}

export function createChatRegistry(): ProviderRegistry<ChatModelProvider> {
  return new ProviderRegistry<ChatModelProvider>("chat model").register(new EchoChatProvider());
}
