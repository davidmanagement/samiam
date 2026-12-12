import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalBackend } from "../../apps/web/src/lib/server/backend/local";
import type { AuthedContext } from "../../apps/web/src/lib/server/backend/types";
import {
  DEFAULT_TTS_VOICE_ID,
  handleTts,
  normalizeTtsText,
  reserveTtsInMemory,
  resetMemoryTtsUsage,
  ttsConfig,
  ttsDailyCharsPerUser,
  type ReserveTts,
} from "../../apps/web/src/lib/server/tts";

const ctx = { user: { id: "user-1" }, tokens: { accessToken: "t" } } as unknown as AuthedContext;
const KEY = "test-key-not-real";

function req(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json", host: "localhost", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const audioResponse = () => new Response(new Uint8Array([1, 2, 3, 4]), { status: 200, headers: { "Content-Type": "audio/mpeg" } });

function deps(overrides: Partial<{ ctx: AuthedContext | null; reserve: ReserveTts; fetchImpl: typeof fetch; env: Record<string, string | undefined> }> = {}) {
  const fetchImpl = vi.fn(async () => audioResponse()) as unknown as typeof fetch;
  return {
    getContext: async () => (overrides.ctx === undefined ? ctx : overrides.ctx),
    reserve: overrides.reserve ?? (async () => "ok" as const),
    fetchImpl: overrides.fetchImpl ?? fetchImpl,
    env: overrides.env ?? { ELEVENLABS_API_KEY: KEY },
  };
}

beforeEach(() => resetMemoryTtsUsage());

describe("TTS settings", () => {
  it("is unconfigured without a key and defaults the voice and daily cap", () => {
    expect(ttsConfig({})).toBeNull();
    expect(ttsConfig({ ELEVENLABS_API_KEY: "  " })).toBeNull();
    expect(ttsConfig({ ELEVENLABS_API_KEY: KEY })).toEqual({ apiKey: KEY, voiceId: DEFAULT_TTS_VOICE_ID, dailyCharsPerUser: 3000 });
    expect(DEFAULT_TTS_VOICE_ID).toBe("IvBUqsKQhksA0kTIJtVp");
    expect(ttsConfig({ ELEVENLABS_API_KEY: KEY, ELEVENLABS_VOICE_ID: "abc/../x" })?.voiceId).toBe(DEFAULT_TTS_VOICE_ID);
    expect(ttsConfig({ ELEVENLABS_API_KEY: KEY, ELEVENLABS_VOICE_ID: "AnotherVoice12345678" })?.voiceId).toBe("AnotherVoice12345678");
  });

  it("reads SAMIAM_TTS_DAILY_CHARS_PER_USER with a safe default", () => {
    expect(ttsDailyCharsPerUser({})).toBe(3000);
    expect(ttsDailyCharsPerUser({ SAMIAM_TTS_DAILY_CHARS_PER_USER: "500" })).toBe(500);
    expect(ttsDailyCharsPerUser({ SAMIAM_TTS_DAILY_CHARS_PER_USER: "0" })).toBe(0);
    expect(ttsDailyCharsPerUser({ SAMIAM_TTS_DAILY_CHARS_PER_USER: "-5" })).toBe(3000);
    expect(ttsDailyCharsPerUser({ SAMIAM_TTS_DAILY_CHARS_PER_USER: "lots" })).toBe(3000);
  });

  it("trims text and rejects empty, non-string or over-600-character input", () => {
    expect(normalizeTtsText("  hello  ")).toBe("hello");
    expect(normalizeTtsText("   ")).toBeNull();
    expect(normalizeTtsText(42)).toBeNull();
    expect(normalizeTtsText("a".repeat(600))).toHaveLength(600);
    expect(normalizeTtsText("a".repeat(601))).toBeNull();
  });
});

describe("POST /api/tts", () => {
  it("requires a signed-in user and never calls ElevenLabs otherwise", async () => {
    const d = deps({ ctx: null });
    const res = await handleTts(req({ text: "hi" }), d);
    expect(res.status).toBe(401);
    expect(d.fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects cross-origin requests", async () => {
    const d = deps();
    const res = await handleTts(req({ text: "hi" }, { origin: "https://evil.example" }), d);
    expect(res.status).toBe(403);
    expect(d.fetchImpl).not.toHaveBeenCalled();
  });

  it("returns 503 when no ElevenLabs key is set, so the browser uses its own speech", async () => {
    const d = deps({ env: {} });
    const res = await handleTts(req({ text: "hi" }), d);
    expect(res.status).toBe(503);
    expect(d.fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects invalid bodies", async () => {
    const d = deps();
    expect((await handleTts(req("not json"), d)).status).toBe(400);
    expect((await handleTts(req({ text: "" }), d)).status).toBe(400);
    expect((await handleTts(req({ text: "a".repeat(601) }), d)).status).toBe(400);
    expect(d.fetchImpl).not.toHaveBeenCalled();
  });

  it("calls ElevenLabs with the flash model and returns audio/mpeg without exposing the key", async () => {
    const d = deps();
    const reserve = vi.fn(async () => "ok" as const);
    const res = await handleTts(req({ text: "  Hello there  " }), { ...d, reserve });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(reserve).toHaveBeenCalledWith(ctx, 11, 3000);

    const [url, init] = (d.fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.elevenlabs.io/v1/text-to-speech/IvBUqsKQhksA0kTIJtVp?output_format=mp3_44100_128");
    expect((init.headers as Record<string, string>)["xi-api-key"]).toBe(KEY);
    expect(JSON.parse(init.body as string)).toEqual({ text: "Hello there", model_id: "eleven_flash_v2_5" });
    res.headers.forEach((v) => expect(v).not.toContain(KEY));
  });

  it("uses ELEVENLABS_VOICE_ID when set", async () => {
    const d = deps({ env: { ELEVENLABS_API_KEY: KEY, ELEVENLABS_VOICE_ID: "AnotherVoice12345678" } });
    await handleTts(req({ text: "hi" }), d);
    const [url] = (d.fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string];
    expect(url).toContain("/text-to-speech/AnotherVoice12345678?");
  });

  it("returns 429 without calling ElevenLabs when the daily cap is reached", async () => {
    const d = deps({ reserve: async () => "cap" });
    const res = await handleTts(req({ text: "hi" }), d);
    expect(res.status).toBe(429);
    expect(d.fetchImpl).not.toHaveBeenCalled();
  });

  it("falls back to the in-memory cap when usage can't be recorded (migration 0006 not run)", async () => {
    const reserve: ReserveTts = async () => "unavailable";
    const env = { ELEVENLABS_API_KEY: KEY, SAMIAM_TTS_DAILY_CHARS_PER_USER: "10" };
    const d = deps({ reserve, env });
    expect((await handleTts(req({ text: "12345" }), d)).status).toBe(200);
    expect((await handleTts(req({ text: "12345" }), d)).status).toBe(200);
    expect((await handleTts(req({ text: "1" }), d)).status).toBe(429);
    // Another user has their own allowance.
    const other = { ...ctx, user: { ...ctx.user, id: "user-2" } } as AuthedContext;
    expect((await handleTts(req({ text: "1234567890" }), { ...d, getContext: async () => other })).status).toBe(200);
  });

  it("treats a throwing usage store like an unavailable one", async () => {
    const d = deps({
      reserve: async () => {
        throw new Error("db down");
      },
    });
    expect((await handleTts(req({ text: "hi" }), d)).status).toBe(200);
  });

  it("returns 502 when ElevenLabs errors or fails, without leaking details", async () => {
    const bad = vi.fn(async () => new Response(JSON.stringify({ detail: "quota " + KEY }), { status: 401 })) as unknown as typeof fetch;
    const res = await handleTts(req({ text: "hi" }), deps({ fetchImpl: bad }));
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain(KEY);

    const throws = vi.fn(async () => {
      throw new Error("network");
    }) as unknown as typeof fetch;
    expect((await handleTts(req({ text: "hi" }), deps({ fetchImpl: throws }))).status).toBe(502);

    const empty = vi.fn(async () => new Response(new Uint8Array(0), { status: 200 })) as unknown as typeof fetch;
    expect((await handleTts(req({ text: "hi" }), deps({ fetchImpl: empty }))).status).toBe(502);
  });
});

describe("cap logic", () => {
  it("in-memory cap resets on a new UTC day", () => {
    const day1 = new Date("2026-12-12T23:00:00Z");
    expect(reserveTtsInMemory("u", 600, 1000, day1)).toBe("ok");
    expect(reserveTtsInMemory("u", 500, 1000, day1)).toBe("cap");
    expect(reserveTtsInMemory("u", 400, 1000, day1)).toBe("ok");
    expect(reserveTtsInMemory("u", 1000, 1000, new Date("2026-12-13T00:00:01Z"))).toBe("ok");
  });

  it("a zero cap turns server voice off", () => {
    expect(reserveTtsInMemory("z", 1, 0)).toBe("cap");
  });

  it("local backend enforces the per-user daily cap", async () => {
    const backend = createLocalBackend(path.join(mkdtempSync(path.join(os.tmpdir(), "samiam-tts-")), "db.json"));
    const signUp = async (email: string) => {
      const r = await backend.auth.signUp({ email, password: "a-strong-test-password", displayName: "T" });
      if (!r.ok || r.value.status !== "signed-in") throw new Error("signup failed");
      const user = await backend.auth.getUser(r.value.tokens);
      return { user: user!, tokens: r.value.tokens } as AuthedContext;
    };
    const a = await signUp("tts-a@example.com");
    const b = await signUp("tts-b@example.com");
    expect(await backend.data.reserveTtsChars(a, 600, 1000)).toBe("ok");
    expect(await backend.data.reserveTtsChars(a, 500, 1000)).toBe("cap");
    expect(await backend.data.reserveTtsChars(a, 400, 1000)).toBe("ok");
    expect(await backend.data.reserveTtsChars(a, 1, 1000)).toBe("cap");
    expect(await backend.data.reserveTtsChars(b, 1000, 1000)).toBe("ok");
    // Voice rows don't count toward the daily message cap or the monthly AI budget.
    expect(await backend.data.countChatUsageSince(a, new Date(0))).toBe(0);
    expect(await backend.data.monthlyAiSpendUsd(a, new Date(0))).toBe(0);
  });
});
