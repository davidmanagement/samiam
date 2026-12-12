import { getPlan } from "@samiam/payments";
import { getBackend } from "@/lib/server/backend";
import { getCurrentContext } from "@/lib/server/session";
import { handleTts } from "@/lib/server/tts";

export const dynamic = "force-dynamic";

/**
 * Speaks a saved AI reply (or the fixed preview line) with ElevenLabs (server-side key).
 * Never speaks text sent by the browser. Non-audio responses tell the browser to use its own speech.
 */
export async function POST(request: Request) {
  const backend = getBackend();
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
