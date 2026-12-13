import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, newNonce } from "@/lib/server/security/csp";
import { baseCookieOptions, cookieName, evaluateSession, sessionPolicy } from "@/lib/server/security/cookies";
import { jwtSecondsLeft } from "@/lib/server/security/jwt";

/**
 * Runs on every page and API request:
 *  1. Sets a per-request Content-Security-Policy nonce (Next.js attaches it to its own scripts).
 *  2. For signed-in areas and the API: enforces idle timeout and absolute session lifetime, refreshes Supabase tokens
 *     before they expire, and rejects requests that carry no session at all.
 * This is a fast gate only: the real session check happens on the server in getCurrentContext().
 */

const PROTECTED_PAGES = ["/dashboard", "/settings", "/characters", "/chat"];
const PUBLIC_API = ["/api/stripe/webhook"];
const SEEN_REFRESH_MS = 60_000;

const isProtectedPage = (p: string) => PROTECTED_PAGES.some((x) => p === x || p.startsWith(x + "/"));
const isProtectedApi = (p: string) => p.startsWith("/api/") && !PUBLIC_API.some((x) => p === x || p.startsWith(x + "/"));

const SESSION_COOKIES = ["samiam_session", "samiam_refresh", "samiam_seen", "samiam_born"] as const;

function deny(request: NextRequest, csp: string, reason?: string): NextResponse {
  const api = request.nextUrl.pathname.startsWith("/api/");
  let res: NextResponse;
  if (api) {
    res = NextResponse.json({ error: "Please log in again." }, { status: 401 });
  } else {
    const url = new URL("/login", request.url);
    if (reason) url.searchParams.set("reason", reason);
    res = NextResponse.redirect(url);
  }
  if (reason || request.cookies.has(cookieName("samiam_session"))) {
    for (const c of SESSION_COOKIES) res.cookies.set(cookieName(c), "", { ...baseCookieOptions(0), expires: new Date(0) });
  }
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

async function refreshTokens(refreshToken: string): Promise<{ access: string; refresh: string } | "rejected" | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  try {
    const res = await fetch(url.replace(/\/+$/, "") + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: { apikey: anon, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 400 || res.status === 401 || res.status === 403) return "rejected";
    if (!res.ok) return null;
    const json = (await res.json()) as { access_token?: string; refresh_token?: string };
    return json.access_token && json.refresh_token ? { access: json.access_token, refresh: json.refresh_token } : null;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const nonce = newNonce();
  let supabaseOrigin: string | undefined;
  try {
    supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : undefined;
  } catch {
    supabaseOrigin = undefined;
  }
  const csp = buildCsp({ nonce, supabaseOrigin, dev: process.env.NODE_ENV !== "production" });
  const path = request.nextUrl.pathname;

  const forwardHeaders = new Headers(request.headers);
  forwardHeaders.set("x-nonce", nonce);
  forwardHeaders.set("Content-Security-Policy", csp);

  const setCookies: { name: string; value: string; maxAge: number }[] = [];

  if (isProtectedPage(path) || isProtectedApi(path)) {
    const nameSession = cookieName("samiam_session");
    const access = request.cookies.get(nameSession)?.value;
    if (!access) return deny(request, csp);

    const now = Date.now();
    const policy = sessionPolicy();
    const born = Number(request.cookies.get(cookieName("samiam_born"))?.value);
    const seen = Number(request.cookies.get(cookieName("samiam_seen"))?.value);
    const verdict = evaluateSession({ now, born: Number.isFinite(born) && born > 0 ? born : undefined, seen: Number.isFinite(seen) && seen > 0 ? seen : undefined, policy });
    if (verdict !== "ok") return deny(request, csp, verdict);

    let cookiePairs = request.cookies.getAll().map((c) => ({ name: c.name, value: c.value }));
    const replace = (name: string, value: string) => {
      cookiePairs = [...cookiePairs.filter((c) => c.name !== name), { name, value }];
    };
    const remaining = Number.isFinite(born) && born > 0 ? Math.max(60, Math.floor((born + policy.absoluteMs - now) / 1000)) : Math.floor(policy.absoluteMs / 1000);

    const refreshToken = request.cookies.get(cookieName("samiam_refresh"))?.value;
    const left = jwtSecondsLeft(access);
    if (refreshToken && left !== null && left < 120) {
      const refreshed = await refreshTokens(refreshToken);
      if (refreshed === "rejected") return deny(request, csp, "expired");
      if (refreshed) {
        setCookies.push({ name: nameSession, value: refreshed.access, maxAge: remaining }, { name: cookieName("samiam_refresh"), value: refreshed.refresh, maxAge: remaining });
        replace(nameSession, refreshed.access);
        replace(cookieName("samiam_refresh"), refreshed.refresh);
      }
    }
    if (!(seen > 0) || now - seen > SEEN_REFRESH_MS) {
      setCookies.push({ name: cookieName("samiam_seen"), value: String(now), maxAge: remaining });
      replace(cookieName("samiam_seen"), String(now));
      if (!(born > 0)) setCookies.push({ name: cookieName("samiam_born"), value: String(now), maxAge: remaining });
    }
    if (setCookies.length > 0) forwardHeaders.set("cookie", cookiePairs.map((c) => c.name + "=" + encodeURIComponent(c.value)).join("; "));
  }

  const response = NextResponse.next({ request: { headers: forwardHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  for (const c of setCookies) response.cookies.set(c.name, c.value, baseCookieOptions(c.maxAge));
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:mp4|jpg|jpeg|png|gif|svg|webp|ico|txt|xml|webmanifest)$).*)",
    },
  ],
};
