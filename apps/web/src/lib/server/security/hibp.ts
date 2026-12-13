import { createHash } from "node:crypto";

export type BreachResult = "breached" | "clean" | "unknown";

/**
 * Checks a password against Have I Been Pwned's Pwned Passwords range API using k-anonymity (free, no key):
 * only the first 5 characters of the password's SHA-1 hash leave the server, never the password or the full hash.
 * Fails open ("unknown") if the service is down or slow, so an outage never blocks sign-up; offline rules still apply.
 * Set SAMIAM_HIBP=off to skip the network call (tests and offline development).
 */
export async function checkBreachedPassword(
  password: string,
  options: { fetchImpl?: typeof fetch; timeoutMs?: number; env?: Record<string, string | undefined> } = {},
): Promise<BreachResult> {
  const env = options.env ?? process.env;
  if (env.SAMIAM_HIBP?.trim().toLowerCase() === "off") return "unknown";
  const sha1 = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);
  const doFetch = options.fetchImpl ?? fetch;
  try {
    const res = await doFetch("https://api.pwnedpasswords.com/range/" + prefix, {
      headers: { "Add-Padding": "true", "User-Agent": "SamIAm-password-check" },
      signal: AbortSignal.timeout(options.timeoutMs ?? 3000),
      cache: "no-store",
    });
    if (!res.ok) return "unknown";
    const body = await res.text();
    for (const line of body.split(/\r?\n/)) {
      const [hash, count] = line.trim().split(":");
      if (hash === suffix) return Number(count) > 0 ? "breached" : "clean";
    }
    return "clean";
  } catch {
    return "unknown";
  }
}

export const BREACHED_MESSAGE =
  "That password has appeared in a known data breach, so attackers already have it. Please choose a different one.";
