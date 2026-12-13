import { getPlan } from "@samiam/payments";
import { getBackend } from "@/lib/server/backend";
import { getCurrentContext } from "@/lib/server/session";
import { LIMITS } from "@/lib/server/security/guard";
import { checkRateLimits } from "@/lib/server/security/ratelimit";
import { handleTts } from "@/lib/server/tts";

export const dynamic = "force-dynamic";

/**
 * Speaks a saved AI reply (or the fixed preview line) with ElevenLabs (server-side key).
 * Never speaks text sent by the browser. Non-audio responses tell the browser to use its own speech.
 */
export async function POST(request: Request) {
  const backend = getBackend();
  const who = await getCurrentContext();
  if (who) {
    const limited = await checkRateLimits(LIMITS.api(who.user.id), { durable: backend.rateLimit });
    if (!limited.allowed) return Response.json({ error: "Too many requests. Please wait a moment." }, { status: 429, headers: { "Retry-After": String(limited.retryAfterSec || 60) } });
  }
  return handleTts(request, {
    getContext: getCurrentContext,
    reserve: (ctx, chars, cap) => backend.data.reserveTtsChars(ctx, chars, cap),
    planVoiceCap: async (ctx) => getPlan(await backend.data.getPlan(ctx)).limits.voiceCharsPerDay,
    loadReply: async (ctx, conversationId, messageId) => {
      const messages = await backend.data.listMessages(ctx, conversationId);
      const i = messages.findIndex((m) => m.id === messageId);
      if (i < 0 || messages[i].role !== "assistant") return null;
      const prev = messages.slice(0, i).reverse().find((m) => m.role === "user");
      return { text: messages[i].content, previousUserText: prev?.content ?? null };
    },
  });
}
