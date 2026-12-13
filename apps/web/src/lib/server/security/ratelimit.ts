import { createHash } from "node:crypto";

/**
 * Brute-force protection. Two layers:
 *  1. In-memory counters (per server instance, always on, free). On serverless hosts instances are short-lived and
 *     not shared, so this alone is best-effort.
 *  2. A shared counter in Postgres (migration 0008, service role only), used when available, so limits hold across instances.
 * Identifiers (emails, IPs, user ids) are hashed before they are used as keys, so no personal data is stored in counters.
 * Any failure of the shared counter fails open (the in-memory layer and Supabase's own auth rate limits still apply).
 */

export interface RateRule {
  scope: string;
  /** What is being limited: an IP address, an email, a user id. Hashed. */
  id: string;
  limit: number;
  windowSec: number;
  /** IP-scoped rules can be relaxed in tests with SAMIAM_RATE_LIMIT_RELAX. */
  relaxable?: boolean;
}

export type DurableHit = (key: string, limit: number, windowSec: number) => Promise<boolean | null>;

export interface RateResult {
  allowed: boolean;
  retryAfterSec: number;
}

const counters = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 5000;

export function resetRateLimits(): void {
  counters.clear();
}

export function memoryHit(key: string, limit: number, windowSec: number, now: number = Date.now()): RateResult {
  if (counters.size > MAX_KEYS) {
    for (const [k, v] of counters) if (v.resetAt <= now) counters.delete(k);
    if (counters.size > MAX_KEYS) counters.clear();
  }
  const entry = counters.get(key);
  if (!entry || entry.resetAt <= now) {
    counters.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    return { allowed: true, retryAfterSec: 0 };
  }
  entry.count += 1;
  if (entry.count > limit) return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  return { allowed: true, retryAfterSec: 0 };
}

export const rateKey = (scope: string, id: string): string =>
  scope + ":" + createHash("sha256").update(id.trim().toLowerCase()).digest("hex").slice(0, 32);

function relaxFactor(env: Record<string, string | undefined>): number {
  const n = Number(env.SAMIAM_RATE_LIMIT_RELAX);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 100000) : 1;
}

/** Checks every rule (each one counts this attempt). Returns the strictest denial, or allowed. */
export async function checkRateLimits(
  rules: RateRule[],
  deps: { durable?: DurableHit | null; now?: number; env?: Record<string, string | undefined> } = {},
): Promise<RateResult> {
  const env = deps.env ?? process.env;
  const factor = relaxFactor(env);
  let worst: RateResult = { allowed: true, retryAfterSec: 0 };
  for (const rule of rules) {
    const limit = rule.relaxable ? rule.limit * factor : rule.limit;
    const key = rateKey(rule.scope, rule.id);
    let result = memoryHit(key, limit, rule.windowSec, deps.now);
    if (result.allowed && deps.durable) {
      try {
        const allowed = await deps.durable(key, limit, rule.windowSec);
        if (allowed === false) result = { allowed: false, retryAfterSec: rule.windowSec };
      } catch {
        // fail open
      }
    }
    if (!result.allowed && result.retryAfterSec >= worst.retryAfterSec) worst = result;
  }
  return worst;
}

export const RATE_LIMIT_MESSAGE = "Too many attempts. Please wait a few minutes and try again.";

export function clientIp(headers: Pick<Headers, "get">): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
