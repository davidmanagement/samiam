import { getBackend } from "@/lib/server/backend";
import { buildAccountExport } from "@/lib/server/account-export";
import { checkRateLimits } from "@/lib/server/security/ratelimit";
import { getCurrentContext } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Downloads everything stored about the signed-in user as JSON. Rate limited; never cached. */
export async function GET() {
  const ctx = await getCurrentContext();
  if (!ctx) return Response.json({ error: "Please log in again." }, { status: 401 });
  const backend = getBackend();
  const limited = await checkRateLimits([{ scope: "export-user", id: ctx.user.id, limit: 5, windowSec: 3600 }], { durable: backend.rateLimit });
  if (!limited.allowed) return Response.json({ error: "Too many exports. Please try again later." }, { status: 429 });
  const body = await buildAccountExport(backend, ctx);
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="samiam-export.json"',
      "Cache-Control": "no-store",
    },
  });
}
