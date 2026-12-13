/**
 * Cookie names and session timing. Edge-safe (used by middleware and server code).
 * In production every cookie uses the "__Host-" prefix: browsers then refuse it unless it is Secure, host-only and path "/",
 * which blocks cookie-injection from sibling subdomains.
 */

export const cookieSecure = (env: Record<string, string | undefined> = process.env): boolean =>
  env.NODE_ENV === "production" && env.SAMIAM_INSECURE_COOKIES !== "true";

type Base = "samiam_session" | "samiam_refresh" | "samiam_seen" | "samiam_born" | "samiam_mfa" | "samiam_recovery";

export const cookieName = (base: Base, env: Record<string, string | undefined> = process.env): string =>
  (cookieSecure(env) ? "__Host-" : "") + base;

export const baseCookieOptions = (maxAgeSec: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: cookieSecure(),
  path: "/",
  maxAge: maxAgeSec,
});

export interface SessionPolicy {
  /** Sign out after this long with no activity. */
  idleMs: number;
  /** Sign out this long after login no matter what. */
  absoluteMs: number;
}

export const DEFAULT_IDLE_MINUTES = 12 * 60;
export const DEFAULT_ABSOLUTE_DAYS = 14;

export function sessionPolicy(env: Record<string, string | undefined> = process.env): SessionPolicy {
  const idle = Number(env.SAMIAM_IDLE_TIMEOUT_MINUTES);
  const abs = Number(env.SAMIAM_SESSION_MAX_DAYS);
  return {
    idleMs: (Number.isFinite(idle) && idle >= 5 && idle <= 60 * 24 * 30 ? idle : DEFAULT_IDLE_MINUTES) * 60_000,
    absoluteMs: (Number.isFinite(abs) && abs >= 1 && abs <= 90 ? abs : DEFAULT_ABSOLUTE_DAYS) * 86_400_000,
  };
}

/** Decides whether a session is still allowed. Missing timestamps (older sessions) are treated as fresh. */
export function evaluateSession(input: { now: number; seen?: number; born?: number; policy: SessionPolicy }): "ok" | "idle" | "expired" {
  const { now, seen, born, policy } = input;
  if (born !== undefined && Number.isFinite(born) && now - born > policy.absoluteMs) return "expired";
  if (seen !== undefined && Number.isFinite(seen) && now - seen > policy.idleMs) return "idle";
  return "ok";
}
