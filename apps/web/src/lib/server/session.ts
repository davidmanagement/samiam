import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getBackend, type AuthedContext, type SessionTokens } from "./backend";
import { baseCookieOptions, cookieName, sessionPolicy } from "./security/cookies";

export const SESSION_COOKIE = "samiam_session";
export const REFRESH_COOKIE = "samiam_refresh";

/** Expires a cookie. A plain delete would be ignored by browsers for "__Host-" cookies, which must always carry the Secure attribute. */
type CookieJar = Awaited<ReturnType<typeof cookies>>;
const expire = (jar: CookieJar, name: string) => jar.set(name, "", { ...baseCookieOptions(0), expires: new Date(0) });

export async function readTokens(): Promise<SessionTokens | null> {
  const jar = await cookies();
  const accessToken = jar.get(cookieName("samiam_session"))?.value;
  if (!accessToken) return null;
  return { accessToken, refreshToken: jar.get(cookieName("samiam_refresh"))?.value };
}

/** Starts a fresh login session: stores the tokens and resets the idle and absolute-lifetime clocks. */
export async function writeTokens(tokens: SessionTokens, options: { keepClock?: boolean } = {}): Promise<void> {
  const jar = await cookies();
  const policy = sessionPolicy();
  const prevBorn = Number(jar.get(cookieName("samiam_born"))?.value);
  const keep = options.keepClock === true && prevBorn > 0;
  const maxAge = keep ? Math.max(60, Math.floor((prevBorn + policy.absoluteMs - Date.now()) / 1000)) : Math.floor(policy.absoluteMs / 1000);
  const opts = baseCookieOptions(maxAge);
  const now = String(Date.now());
  jar.set(cookieName("samiam_session"), tokens.accessToken, opts);
  if (tokens.refreshToken) jar.set(cookieName("samiam_refresh"), tokens.refreshToken, opts);
  else expire(jar, cookieName("samiam_refresh"));
  jar.set(cookieName("samiam_born"), keep ? String(prevBorn) : now, opts);
  jar.set(cookieName("samiam_seen"), now, opts);
}

export async function clearTokens(): Promise<void> {
  const jar = await cookies();
  for (const name of ["samiam_session", "samiam_refresh", "samiam_seen", "samiam_born", "samiam_mfa", "samiam_recovery"] as const) {
    expire(jar, cookieName(name));
  }
}

/** First-factor-only login waiting for its two-step code. Short-lived; the tokens cannot be used as a session. */
export interface PendingMfa {
  accessToken: string;
  refreshToken?: string;
  factorId: string;
  at: number;
}
export const MFA_PENDING_SECONDS = 300;

export async function writePendingMfa(p: Omit<PendingMfa, "at">): Promise<void> {
  const jar = await cookies();
  jar.set(cookieName("samiam_mfa"), JSON.stringify({ ...p, at: Date.now() } satisfies PendingMfa), baseCookieOptions(MFA_PENDING_SECONDS));
}

export async function readPendingMfa(): Promise<PendingMfa | null> {
  const jar = await cookies();
  const raw = jar.get(cookieName("samiam_mfa"))?.value;
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as PendingMfa;
    if (typeof p.accessToken !== "string" || typeof p.factorId !== "string" || typeof p.at !== "number") return null;
    return Date.now() - p.at > MFA_PENDING_SECONDS * 1000 ? null : p;
  } catch {
    return null;
  }
}

export async function clearPendingMfa(): Promise<void> {
  expire(await cookies(), cookieName("samiam_mfa"));
}

/** A password-reset session (from the emailed link). Only usable on the reset page. */
export async function writeRecovery(tokens: SessionTokens): Promise<void> {
  const jar = await cookies();
  jar.set(cookieName("samiam_recovery"), JSON.stringify(tokens), baseCookieOptions(900));
}

export async function readRecovery(): Promise<SessionTokens | null> {
  const raw = (await cookies()).get(cookieName("samiam_recovery"))?.value;
  if (!raw) return null;
  try {
    const t = JSON.parse(raw) as SessionTokens;
    return typeof t.accessToken === "string" ? t : null;
  } catch {
    return null;
  }
}

export async function clearRecovery(): Promise<void> {
  expire(await cookies(), cookieName("samiam_recovery"));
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
