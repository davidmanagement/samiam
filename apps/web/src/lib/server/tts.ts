import type { AuthedContext } from "./backend/types";

type Env = Record<string, string | undefined>;

export const DEFAULT_TTS_VOICE_ID = "IvBUqsKQhksA0kTIJtVp";
export const TTS_MODEL_ID = "eleven_flash_v2_5";
export const TTS_MAX_CHARS = 600;
export const DEFAULT_TTS_DAILY_CHARS_PER_USER = 3000;

const VOICE_ID_RE = /^[A-Za-z0-9]{10,40}$/;

export interface TtsConfig {
  apiKey: string;
  voiceId: string;
  dailyCharsPerUser: number;
}

/** Reads the ElevenLabs settings. Returns null when no key is set (read-aloud then uses browser speech). */
export function ttsConfig(env: Env = process.env): TtsConfig | null {
  const apiKey = env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) return null;
  const voice = env.ELEVENLABS_VOICE_ID?.trim();
  const voiceId = voice && VOICE_ID_RE.test(voice) ? voice : DEFAULT_TTS_VOICE_ID;
  return { apiKey, voiceId, dailyCharsPerUser: ttsDailyCharsPerUser(env) };
}

export function ttsDailyCharsPerUser(env: Env = process.env): number {
  const raw = env.SAMIAM_TTS_DAILY_CHARS_PER_USER?.trim();
  if (!raw) return DEFAULT_TTS_DAILY_CHARS_PER_USER;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 1_000_000 ? n : DEFAULT_TTS_DAILY_CHARS_PER_USER;
}

/** Trims the text; returns null if it isn't a non-empty string of at most TTS_MAX_CHARS characters. */
export function normalizeTtsText(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const text = input.trim();
  if (!text || text.length > TTS_MAX_CHARS) return null;
  return text;
}

export type ReserveResult = "ok" | "cap" | "unavailable";

/** Reserves characters against the signed-in user's daily cap. "unavailable" = the usage store can't record it (e.g. migration 0006 not run). */
export type ReserveTts = (ctx: AuthedContext, chars: number, cap: number) => Promise<ReserveResult>;

// Best-effort fallback when the database can't record TTS usage: per-user counts in this server instance's memory.
const memoryUsage = new Map<string, { day: string; used: number }>();

export function reserveTtsInMemory(userId: string, chars: number, cap: number, now: Date = new Date()): ReserveResult {
  const day = now.toISOString().slice(0, 10);
  const cur = memoryUsage.get(userId);
  const used = cur && cur.day === day ? cur.used : 0;
  if (used + chars > cap) return "cap";
  memoryUsage.set(userId, { day, used: used + chars });
  return "ok";
}

export function resetMemoryTtsUsage(): void {
  memoryUsage.clear();
}

/** The fixed line the character-page and wizard voice previews speak with the server voice. */
export const TTS_PREVIEW_LINE = "Hi! I'm an AI character on SamIAm, and it's nice to meet you.";

/** A saved AI reply in one of the user's own conversations, plus the user message just before it. */
export interface StoredReply {
  text: string;
  previousUserText: string | null;
}

export type LoadReply = (ctx: AuthedContext, conversationId: string, messageId: string) => Promise<StoredReply | null>;

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9']+/g, " ").trim().split(" ").filter(Boolean);

/**
 * True when the reply repeats a run of ECHO_WORDS or more consecutive words from the user's message.
 * The server voice is the founder's own cloned voice, and users must never be able to make it say their
 * words (for example "repeat after me: ..."), so such replies are read by the browser's voice instead.
 */
export const ECHO_WORDS = 5;
export function echoesUserText(reply: string, userText: string | null): boolean {
  if (!userText) return false;
  const u = words(userText);
  if (u.length < ECHO_WORDS) {
    // Short messages: block an exact repeat of the whole message.
    const joined = u.join(" ");
    return joined.length > 0 && u.length >= 2 && (" " + words(reply).join(" ") + " ").includes(" " + joined + " ");
  }
  const r = " " + words(reply).join(" ") + " ";
  for (let i = 0; i + ECHO_WORDS <= u.length; i++) {
    if (r.includes(" " + u.slice(i, i + ECHO_WORDS).join(" ") + " ")) return true;
  }
  return false;
}

export interface TtsDeps {
  getContext: () => Promise<AuthedContext | null>;
  reserve: ReserveTts;
  /** Loads a saved assistant reply. Only stored AI replies (or the fixed preview line) are ever spoken. */
  loadReply: LoadReply;
  /** The user's plan allowance in characters per day; the lower of this and the env cap applies. */
  planVoiceCap?: (ctx: AuthedContext) => Promise<number>;
  fetchImpl?: typeof fetch;
  env?: Env;
}

const ID_RE = /^[0-9A-Za-z-]{1,64}$/;

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const json = (status: number, reason: string) =>
  Response.json({ error: reason }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Turns text into speech with ElevenLabs. Every non-audio response makes the browser fall back to its own speech.
 * The API key is only used in the outgoing request header and never returned.
 */
export async function handleTts(request: Request, deps: TtsDeps): Promise<Response> {
  if (!sameOrigin(request)) return json(403, "forbidden");
  const ctx = await deps.getContext();
  if (!ctx) return json(401, "unauthenticated");
  const config = ttsConfig(deps.env ?? process.env);
  if (!config) return json(503, "unconfigured");

  // Never speak text sent by the browser: only the fixed preview line or a saved AI reply (D-039).
  let body: { preview?: unknown; conversationId?: unknown; messageId?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json(400, "invalid");
  }
  let raw: string | null = null;
  if (body?.preview === true) {
    raw = TTS_PREVIEW_LINE;
  } else if (typeof body?.conversationId === "string" && typeof body?.messageId === "string" && ID_RE.test(body.conversationId) && ID_RE.test(body.messageId)) {
    let reply: StoredReply | null = null;
    try {
      reply = await deps.loadReply(ctx, body.conversationId, body.messageId);
    } catch {
      reply = null;
    }
    if (!reply) return json(404, "not_found");
    if (echoesUserText(reply.text, reply.previousUserText)) return json(422, "echo");
    raw = reply.text;
  } else {
    return json(400, "invalid");
  }
  const text = normalizeTtsText(raw);
  if (!text) return json(400, "invalid");

  let cap = config.dailyCharsPerUser;
  if (deps.planVoiceCap) {
    try {
      cap = Math.min(cap, await deps.planVoiceCap(ctx));
    } catch {
      // Plan unknown: keep the env cap.
    }
  }

  let reserved: ReserveResult;
  try {
    reserved = await deps.reserve(ctx, text.length, cap);
  } catch {
    reserved = "unavailable";
  }
  if (reserved === "unavailable") reserved = reserveTtsInMemory(ctx.user.id, text.length, cap);
  if (reserved === "cap") return json(429, "daily_cap");

  const doFetch = deps.fetchImpl ?? fetch;
  let upstream: Response;
  try {
    upstream = await doFetch(
      "https://api.elevenlabs.io/v1/text-to-speech/" + encodeURIComponent(config.voiceId) + "?output_format=mp3_44100_128",
      {
        method: "POST",
        headers: { "xi-api-key": config.apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({ text, model_id: TTS_MODEL_ID }),
        signal: AbortSignal.timeout(20000),
      },
    );
  } catch {
    return json(502, "upstream_error");
  }
  if (!upstream.ok) return json(502, "upstream_error");
  const audio = await upstream.arrayBuffer();
  if (audio.byteLength === 0) return json(502, "upstream_error");
  return new Response(audio, {
    status: 200,
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store", "Content-Length": String(audio.byteLength) },
  });
}
