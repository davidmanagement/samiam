import { headers } from "next/headers";
import { getBackend } from "@/lib/server/backend";
import { RATE_LIMIT_MESSAGE, checkRateLimits, clientIp, type RateRule } from "./ratelimit";

/** Standard limits for the sensitive entry points. Numbers are per window. */
export const LIMITS = {
  login: (ip: string, email: string): RateRule[] => [
    { scope: "login-ip", id: ip, limit: 30, windowSec: 600, relaxable: true },
    { scope: "login-acct-ip", id: email + "|" + ip, limit: 8, windowSec: 600 },
    { scope: "login-acct", id: email, limit: 30, windowSec: 3600 },
  ],
  signup: (ip: string): RateRule[] => [{ scope: "signup-ip", id: ip, limit: 6, windowSec: 3600, relaxable: true }],
  reset: (ip: string, email: string): RateRule[] => [
    { scope: "reset-ip", id: ip, limit: 6, windowSec: 3600, relaxable: true },
    { scope: "reset-acct", id: email, limit: 3, windowSec: 3600 },
  ],
  mfa: (ip: string, subject: string): RateRule[] => [
    { scope: "mfa-ip", id: ip, limit: 30, windowSec: 600, relaxable: true },
    { scope: "mfa-subject", id: subject, limit: 6, windowSec: 600 },
  ],
  sensitive: (userId: string): RateRule[] => [{ scope: "sensitive-user", id: userId, limit: 8, windowSec: 600 }],
  api: (userId: string): RateRule[] => [{ scope: "api-user", id: userId, limit: 40, windowSec: 60 }],
};

export async function requestIp(): Promise<string> {
  return clientIp(await headers());
}

/** Returns an error message when the caller is over a limit, otherwise null. */
export async function rateLimited(rules: RateRule[]): Promise<string | null> {
  const result = await checkRateLimits(rules, { durable: getBackend().rateLimit });
  return result.allowed ? null : RATE_LIMIT_MESSAGE;
}
