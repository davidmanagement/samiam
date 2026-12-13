import { getBackend } from "@/lib/server/backend";
import { gotrue } from "@/lib/server/security/gotrue";
import { baseCookieOptions, cookieName } from "@/lib/server/security/cookies";
import { NextResponse } from "next/server";
import { checkRateLimits, clientIp } from "@/lib/server/security/ratelimit";

export const dynamic = "force-dynamic";

/** Receives the reset session from the browser (it arrives in the URL fragment), checks it with Supabase, and keeps it in an httpOnly cookie. */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin) {
    try {
      if (new URL(origin).host !== host) return Response.json({ error: "Forbidden." }, { status: 403 });
    } catch {
      return Response.json({ error: "Forbidden." }, { status: 403 });
    }
  }
  const backend = getBackend();
  const limited = await checkRateLimits([{ scope: "recovery-ip", id: clientIp(request.headers), limit: 20, windowSec: 600, relaxable: true }]);
  if (!limited.allowed) return Response.json({ error: "Too many attempts." }, { status: 429 });
  if (backend.mode !== "supabase") return Response.json({ error: "Not available." }, { status: 404 });
  let body: { access_token?: unknown; refresh_token?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  if (typeof body.access_token !== "string" || body.access_token.length > 4000) return Response.json({ error: "Invalid request." }, { status: 400 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;
  const check = await gotrue(url, anon, "/user", { token: body.access_token }).catch(() => null);
  if (!check?.ok) return Response.json({ error: "Invalid or expired link." }, { status: 400 });
  const res = new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  res.cookies.set(
    cookieName("samiam_recovery"),
    JSON.stringify({ accessToken: body.access_token, refreshToken: typeof body.refresh_token === "string" ? body.refresh_token : undefined }),
    baseCookieOptions(900),
  );
  return res;
}
