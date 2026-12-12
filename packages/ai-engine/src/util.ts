import type { ChatModelProvider, ChatMessage, ChatRequest, ChatResponse, ChatUsage, ModelPricing } from "./types";

/** Rough token estimate (about 4 characters per token) for budgeting before a real tokenizer is wired in. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function estimateMessagesTokens(messages: ChatMessage[]): number {
  return messages.reduce((sum, m) => sum + estimateTokens(m.content) + 4, 0);
}

/** Cost in micro-dollars (1e-6 USD). tokens x USD-per-million = micro-dollars. */
export function estimateCostMicros(usage: ChatUsage, pricing: ModelPricing): number {
  return Math.round(usage.inputTokens * pricing.inputPerMillionUsd + usage.outputTokens * pricing.outputPerMillionUsd);
}

export async function collectStream(provider: ChatModelProvider, request: ChatRequest): Promise<ChatResponse> {
  let content = "";
  let usage: ChatUsage | null = null;
  let model = provider.model;
  for await (const event of provider.stream(request)) {
    if (event.type === "delta") content += event.text;
    else {
      usage = event.usage;
      model = event.model;
    }
  }
  return {
    content,
    usage: usage ?? { inputTokens: estimateMessagesTokens(request.messages), outputTokens: estimateTokens(content) },
    provider: provider.id,
    model,
  };
}

/** Reads a server-sent-events body and yields each "data:" payload. */
export async function* readSseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let data: string[] = [];
  const flush = function* () {
    if (data.length) yield data.join("\n");
    data = [];
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).replace(/\r$/, "");
        buffer = buffer.slice(nl + 1);
        if (line === "") yield* flush();
        else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      }
    }
    buffer += decoder.decode();
    if (buffer.startsWith("data:")) data.push(buffer.slice(5).replace(/^ /, ""));
    yield* flush();
  } finally {
    reader.releaseLock();
  }
}

/** Known list prices (USD per 1M text tokens), checked Dec 12, 2026 on the vendors' pricing pages. */
export const KNOWN_PRICING: Record<string, ModelPricing> = {
  "gpt-6-luna": { inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.5 },
  "gpt-4.1-mini": { inputPerMillionUsd: 0.4, outputPerMillionUsd: 1.6 },
  "gpt-4o-mini": { inputPerMillionUsd: 0.15, outputPerMillionUsd: 0.6 },
  "gemini-2.5-flash-lite": { inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.4 },
};

export function pricingFor(model: string, fallback: ModelPricing, env: Record<string, string | undefined> = {}): ModelPricing {
  const input = Number(env.AI_PRICE_INPUT_PER_M);
  const output = Number(env.AI_PRICE_OUTPUT_PER_M);
  if (env.AI_PRICE_INPUT_PER_M && env.AI_PRICE_OUTPUT_PER_M && input >= 0 && output >= 0) {
    return { inputPerMillionUsd: input, outputPerMillionUsd: output };
  }
  return KNOWN_PRICING[model] ?? fallback;
}
