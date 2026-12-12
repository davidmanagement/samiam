import { ProviderRegistry } from "@samiam/shared";
import { StandInChatProvider } from "./standin";
import type { ChatModelProvider, ChatRequest, ChatStreamEvent } from "./types";
import { collectStream, estimateMessagesTokens, estimateTokens } from "./util";

export * from "./types";
export * from "./util";
export * from "./standin";
export * from "./openai";
export * from "./gemini";
export * from "./env";

/**
 * Development-only provider: no network, no cost, deterministic.
 * Clearly marks its output so it can never be mistaken for a real model.
 */
export class EchoChatProvider implements ChatModelProvider {
  readonly id = "echo";
  readonly model = "echo-1";
  readonly pricing = { inputPerMillionUsd: 0, outputPerMillionUsd: 0 };
  readonly isStandIn = true;

  async *stream(request: ChatRequest): AsyncGenerator<ChatStreamEvent> {
    const lastUser = [...request.messages].reverse().find((m) => m.role === "user");
    const content = "[dev echo] " + (lastUser ? lastUser.content : "(no user message)");
    yield { type: "delta", text: content };
    yield { type: "done", usage: { inputTokens: estimateMessagesTokens(request.messages), outputTokens: estimateTokens(content) }, model: this.model };
  }

  generate(request: ChatRequest) {
    return collectStream(this, request);
  }
}

/** Keyless providers only; OpenAI and Gemini are created from env by createChatProviderFromEnv. */
export function createChatRegistry(): ProviderRegistry<ChatModelProvider> {
  return new ProviderRegistry<ChatModelProvider>("chat model").register(new EchoChatProvider()).register(new StandInChatProvider());
}
