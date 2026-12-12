import { getBackend } from "@/lib/server/backend";
import { getCurrentContext } from "@/lib/server/session";
import { handleTts } from "@/lib/server/tts";

export const dynamic = "force-dynamic";

/** Speaks text with ElevenLabs (server-side key). Non-audio responses tell the browser to use its own speech. */
export async function POST(request: Request) {
  return handleTts(request, {
    getContext: getCurrentContext,
    reserve: (ctx, chars, cap) => getBackend().data.reserveTtsChars(ctx, chars, cap),
  });
}
