import { getBackend } from "@/lib/server/backend";
import { getChatDeps } from "@/lib/server/ai";
import { runChatTurn, type ChatEvent } from "@/lib/server/chat";
import { getCurrentContext } from "@/lib/server/session";
import { LIMITS } from "@/lib/server/security/guard";
import { checkRateLimits } from "@/lib/server/security/ratelimit";

export const dynamic = "force-dynamic";

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

/** Sends a chat message and streams the reply as newline-delimited JSON events. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const ctx = await getCurrentContext();
  if (!ctx) return Response.json({ error: "Please log in again." }, { status: 401 });
  const limited = await checkRateLimits(LIMITS.api(ctx.user.id), { durable: getBackend().rateLimit });
  if (!limited.allowed) return Response.json({ error: "You're sending messages very quickly. Please wait a moment." }, { status: 429, headers: { "Retry-After": String(limited.retryAfterSec || 60) } });
  const { id } = await params;
  if (!ID_RE.test(id)) return Response.json({ error: "Not found." }, { status: 404 });
  let body: { content?: unknown };
  try {
    body = (await request.json()) as { content?: unknown };
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const encoder = new TextEncoder();
  const deps = { ...getChatDeps(), backend: getBackend() };
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        for await (const event of runChatTurn(ctx, id, body?.content, deps)) send(event);
      } catch {
        send({ type: "error", message: "Something went wrong. Please try again." });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
