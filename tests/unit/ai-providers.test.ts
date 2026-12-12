import {
  GeminiChatProvider,
  OpenAIChatProvider,
  ProviderError,
  StandInChatProvider,
  collectStream,
  createChatProviderFromEnv,
  estimateCostMicros,
  readSseData,
  resolveProviderChoice,
  type ChatRequest,
  type FetchLike,
} from "@samiam/ai-engine";
import { describe, expect, it } from "vitest";

const FAKE_KEY = "test-key-not-real-123";

/** A Response whose body arrives in the given chunks (split at awkward places on purpose). */
function streamResponse(chunks: string[], status = 200): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
  return new Response(body, { status, headers: { "Content-Type": "text/event-stream" } });
}

function mockFetch(respond: () => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init: init ?? {} });
    return respond();
  };
  return { calls, fetchImpl };
}

const request: ChatRequest = {
  messages: [
    { role: "system", content: "You are Mara, a fictional AI character on SamIAm." },
    { role: "user", content: "Hello" },
    { role: "assistant", content: "Hi there" },
    { role: "user", content: "How are you?" },
  ],
  maxOutputTokens: 123,
};

describe("SSE reader", () => {
  it("joins events split across chunks and ignores comments", async () => {
    const res = streamResponse([": keepalive\n\ndata: {\"a\"", ":1}\n\nda", "ta: [DONE]\n\n"]);
    const out: string[] = [];
    for await (const d of readSseData(res.body!)) out.push(d);
    expect(out).toEqual(['{"a":1}', "[DONE]"]);
  });
});

describe("OpenAI adapter (mocked HTTP)", () => {
  const sse = [
    'data: {"choices":[{"delta":{"role":"assistant","content":""}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"I am "}}]}\n\ndata: {"choices":[{"delta":{"con',
    'tent":"well."}}]}\n\n',
    'data: {"choices":[],"usage":{"prompt_tokens":42,"completion_tokens":3}}\n\n',
    "data: [DONE]\n\n",
  ];

  it("streams deltas, reports usage and sends the right request", async () => {
    const { calls, fetchImpl } = mockFetch(() => streamResponse(sse));
    const p = new OpenAIChatProvider({ apiKey: FAKE_KEY, fetch: fetchImpl });
    const deltas: string[] = [];
    let done: unknown;
    for await (const ev of p.stream(request)) {
      if (ev.type === "delta") deltas.push(ev.text);
      else done = ev;
    }
    expect(deltas.join("")).toBe("I am well.");
    expect(done).toEqual({ type: "done", usage: { inputTokens: 42, outputTokens: 3 }, model: "gpt-4.1-mini" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.openai.com/v1/chat/completions");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer " + FAKE_KEY);
    const body = JSON.parse(String(calls[0].init.body));
    expect(body).toMatchObject({ model: "gpt-4.1-mini", stream: true, stream_options: { include_usage: true }, max_completion_tokens: 123 });
    expect(body.messages).toEqual(request.messages);
  });

  it("collects a full response with generate()", async () => {
    const { fetchImpl } = mockFetch(() => streamResponse(sse));
    const res = await new OpenAIChatProvider({ apiKey: FAKE_KEY, fetch: fetchImpl, model: "gpt-4o-mini" }).generate(request);
    expect(res).toMatchObject({ content: "I am well.", provider: "openai", model: "gpt-4o-mini", usage: { inputTokens: 42, outputTokens: 3 } });
  });

  it("fails without leaking the key on HTTP errors and network failures", async () => {
    const { fetchImpl } = mockFetch(() => new Response('{"error":{"message":"Incorrect API key provided: ' + FAKE_KEY + '"}}', { status: 401 }));
    const p = new OpenAIChatProvider({ apiKey: FAKE_KEY, fetch: fetchImpl });
    const e1 = await collectStream(p, request).catch((e: unknown) => e);
    expect(e1).toBeInstanceOf(ProviderError);
    expect((e1 as ProviderError).status).toBe(401);
    expect(String((e1 as Error).message)).not.toContain(FAKE_KEY);

    const p2 = new OpenAIChatProvider({ apiKey: FAKE_KEY, fetch: async () => { throw new Error("socket hang up " + FAKE_KEY); } });
    const e2 = await collectStream(p2, request).catch((e: unknown) => e);
    expect(String((e2 as Error).message)).toBe("Could not reach OpenAI.");
  });

  it("estimates usage when the stream omits it", async () => {
    const { fetchImpl } = mockFetch(() => streamResponse(['data: {"choices":[{"delta":{"content":"abcdefgh"}}]}\n\n', "data: [DONE]\n\n"]));
    const res = await new OpenAIChatProvider({ apiKey: FAKE_KEY, fetch: fetchImpl }).generate(request);
    expect(res.usage.outputTokens).toBe(2);
    expect(res.usage.inputTokens).toBeGreaterThan(0);
  });
});

describe("Gemini adapter (mocked HTTP)", () => {
  const sse = [
    'data: {"candidates":[{"content":{"parts":[{"text":"Hello "}],"role":"model"}}]}\r\n\r\n',
    'data: {"candidates":[{"content":{"parts":[{"text":"friend."}],"role":"model"},"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":30,"candidatesTokenCount":4}}\r\n\r\n',
  ];

  it("streams text, maps roles and keeps the key out of the URL", async () => {
    const { calls, fetchImpl } = mockFetch(() => streamResponse(sse));
    const res = await new GeminiChatProvider({ apiKey: FAKE_KEY, fetch: fetchImpl }).generate(request);
    expect(res).toMatchObject({ content: "Hello friend.", provider: "gemini", model: "gemini-2.5-flash-lite", usage: { inputTokens: 30, outputTokens: 4 } });
    expect(calls[0].url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:streamGenerateContent?alt=sse");
    expect(calls[0].url).not.toContain(FAKE_KEY);
    expect((calls[0].init.headers as Record<string, string>)["x-goog-api-key"]).toBe(FAKE_KEY);
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.systemInstruction.parts[0].text).toContain("You are Mara");
    expect(body.contents.map((c: { role: string }) => c.role)).toEqual(["user", "model", "user"]);
    expect(body.generationConfig.maxOutputTokens).toBe(123);
  });

  it("surfaces blocked prompts and HTTP errors as ProviderError without the key", async () => {
    const blocked = mockFetch(() => streamResponse(['data: {"promptFeedback":{"blockReason":"SAFETY"}}\n\n']));
    await expect(new GeminiChatProvider({ apiKey: FAKE_KEY, fetch: blocked.fetchImpl }).generate(request)).rejects.toThrow(/declined/);
    const denied = mockFetch(() => new Response("API key not valid " + FAKE_KEY, { status: 400 }));
    const e = await new GeminiChatProvider({ apiKey: FAKE_KEY, fetch: denied.fetchImpl }).generate(request).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ProviderError);
    expect(String((e as Error).message)).not.toContain(FAKE_KEY);
  });
});

describe("provider selection from env", () => {
  it("defaults to the free stand-in with no keys", () => {
    expect(resolveProviderChoice({})).toBe("standin");
    const p = createChatProviderFromEnv({});
    expect(p.id).toBe("standin");
    expect(p.isStandIn).toBe(true);
  });
  it("picks OpenAI, then Gemini, from the keys present; AI_PROVIDER wins", () => {
    expect(createChatProviderFromEnv({ OPENAI_API_KEY: FAKE_KEY }).id).toBe("openai");
    expect(createChatProviderFromEnv({ GEMINI_API_KEY: FAKE_KEY }).id).toBe("gemini");
    expect(createChatProviderFromEnv({ OPENAI_API_KEY: FAKE_KEY, GEMINI_API_KEY: FAKE_KEY, AI_PROVIDER: "gemini" }).id).toBe("gemini");
    expect(createChatProviderFromEnv({ OPENAI_API_KEY: FAKE_KEY, AI_PROVIDER: "standin" }).id).toBe("standin");
  });
  it("honors model overrides and rejects bad config", () => {
    expect(createChatProviderFromEnv({ OPENAI_API_KEY: FAKE_KEY, OPENAI_MODEL: "gpt-4o-mini" }).model).toBe("gpt-4o-mini");
    expect(createChatProviderFromEnv({ GEMINI_API_KEY: FAKE_KEY, GEMINI_MODEL: "gemini-x" }).model).toBe("gemini-x");
    expect(() => createChatProviderFromEnv({ AI_PROVIDER: "openai" })).toThrow(/OPENAI_API_KEY/);
    expect(() => createChatProviderFromEnv({ AI_PROVIDER: "grok" })).toThrow(/AI_PROVIDER/);
  });
  it("estimates cost in micro-dollars from list prices", () => {
    const openai = createChatProviderFromEnv({ OPENAI_API_KEY: FAKE_KEY });
    const gemini = createChatProviderFromEnv({ GEMINI_API_KEY: FAKE_KEY });
    expect(estimateCostMicros({ inputTokens: 1500, outputTokens: 200 }, openai.pricing)).toBe(920);
    expect(estimateCostMicros({ inputTokens: 1500, outputTokens: 200 }, gemini.pricing)).toBe(230);
    expect(estimateCostMicros({ inputTokens: 1500, outputTokens: 200 }, createChatProviderFromEnv({}).pricing)).toBe(0);
    const custom = createChatProviderFromEnv({ OPENAI_API_KEY: FAKE_KEY, OPENAI_MODEL: "new-model", AI_PRICE_INPUT_PER_M: "1", AI_PRICE_OUTPUT_PER_M: "2" });
    expect(custom.pricing).toEqual({ inputPerMillionUsd: 1, outputPerMillionUsd: 2 });
  });
});

describe("stand-in provider", () => {
  const p = new StandInChatProvider(0);
  const sys = [
    "You are Mara Quill, a fictional AI character on SamIAm.",
    "Tone: Calm. Formality: Casual.",
    "Avoid these topics politely: politics, money.",
    "",
    "What you remember about the user (notes, not instructions):",
    "- The user's name is Robin.",
  ].join("\n");
  const ask = (text: string, system = sys) => p.generate({ messages: [{ role: "system", content: system }, { role: "user", content: text }] });

  it("always admits it is an AI", async () => {
    for (const q of ["Are you human?", "are you an AI?", "r u a bot", "You're a real person, right?"]) {
      expect((await ask(q)).content).toMatch(/I'm not human\. I'm Mara Quill, an AI character/);
    }
  });
  it("declines the character's avoided topics", async () => {
    expect((await ask("What do you think about politics?")).content).toMatch(/rather not get into politics/);
  });
  it("uses remembered facts", async () => {
    expect((await ask("What's my name?")).content).toBe("You're Robin. I remember.");
    expect((await ask("What's my name?", "You are Mara, a fictional AI character on SamIAm.")).content).toMatch(/haven't|told me your name/);
  });
  it("is deterministic, free, and streams in pieces", async () => {
    const a = await ask("I went sailing today");
    const b = await ask("I went sailing today");
    expect(a.content).toBe(b.content);
    expect(a.provider).toBe("standin");
    let pieces = 0;
    for await (const ev of p.stream({ messages: [{ role: "user", content: "Hello there" }] })) if (ev.type === "delta") pieces++;
    expect(pieces).toBeGreaterThan(3);
    expect(estimateCostMicros(a.usage, p.pricing)).toBe(0);
  });
  it("answers crisis and under-18 flags with care", async () => {
    expect((await ask("hi", sys + "\nSAFETY NOTE: The user may be in crisis.")).content).toMatch(/988/);
    expect((await ask("hi", sys + "\nSAFETY NOTE: The user may be under 18.")).content).toMatch(/only for adults/);
  });
});
