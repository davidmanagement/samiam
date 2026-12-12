import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getBackend, type AuthedContext, type SessionTokens } from "./backend";

export const SESSION_COOKIE = "samiam_session";
export const REFRESH_COOKIE = "samiam_refresh";
const MAX_AGE = 60 * 60 * 24 * 30;

const secure = () => process.env.NODE_ENV === "production" && process.env.SAMIAM_INSECURE_COOKIES !== "true";

export async function readTokens(): Promise<SessionTokens | null> {
  const jar = await cookies();
  const accessToken = jar.get(SESSION_COOKIE)?.value;
  if (!accessToken) return null;
  return { accessToken, refreshToken: jar.get(REFRESH_COOKIE)?.value };
}

export async function writeTokens(tokens: SessionTokens): Promise<void> {
  const jar = await cookies();
  const opts = { httpOnly: true, sameSite: "lax" as const, secure: secure(), path: "/", maxAge: MAX_AGE };
  jar.set(SESSION_COOKIE, tokens.accessToken, opts);
  if (tokens.refreshToken) jar.set(REFRESH_COOKIE, tokens.refreshToken, opts);
}

export async function clearTokens(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(REFRESH_COOKIE);
}

/** The signed-in user for this request, or null. Cached per request. */
export const getCurrentContext = cache(async (): Promise<AuthedContext | null> => {
  const tokens = await readTokens();
  if (!tokens) return null;
  const user = await getBackend().auth.getUser(tokens);
  return user ? { user, tokens } : null;
});

export async function requireContext(): Promise<AuthedContext> {
  const ctx = await getCurrentContext();
  if (!ctx) redirect("/login");
  return ctx;
}
