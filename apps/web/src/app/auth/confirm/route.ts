import { NextResponse, type NextRequest } from "next/server";
import { getBackend } from "@/lib/server/backend";
import { gotrue } from "@/lib/server/security/gotrue";
import { checkRateLimits, clientIp } from "@/lib/server/security/ratelimit";
import { baseCookieOptions, cookieName } from "@/lib/server/security/cookies";

export const dynamic = "force-dynamic";

/**
 * Optional safer reset link: if the Supabase "Reset password" email template links to
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery
 * the token is exchanged here on the server and never touches the browser's address bar history or page scripts.
 * (Works alongside the default fragment-based link handled by /reset-password.)
 */
export async function GET(request: NextRequest) {
  const fail = NextResponse.redirect(new URL("/reset-password", request.url));
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  if (params.get("type") !== "recovery" || !tokenHash || tokenHash.length > 500 || getBackend().mode !== "supabase") return fail;
  const limited = await checkRateLimits([{ scope: "confirm-ip", id: clientIp(request.headers), limit: 20, windowSec: 600, relaxable: true }]);
  if (!limited.allowed) return fail;
  const res = await gotrue<{ access_token?: string; refresh_token?: string }>(
    process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
    "/verify",
    { method: "POST", body: { type: "recovery", token_hash: tokenHash } },
  ).catch(() => null);
  if (!res?.ok || !res.json.access_token) return fail;
  const done = NextResponse.redirect(new URL("/reset-password", request.url));
  done.cookies.set(cookieName("samiam_recovery"), JSON.stringify({ accessToken: res.json.access_token, refreshToken: res.json.refresh_token }), baseCookieOptions(900));
  done.headers.set("Cache-Control", "no-store");
  return done;
}
