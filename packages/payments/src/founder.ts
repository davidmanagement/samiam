/**
 * Founding Member Pass redemption (D-051): pure helpers. The pass is a Gumroad license key that grants Plus
 * for 12 months, once, to one account. Verification calls Gumroad's license API
 * (https://gumroad.com/help/article/76-license-keys, checked Dec 12, 2026).
 */

/** subscriptions.provider_ref prefix that marks a pass entitlement (it expires, unlike Stripe rows). */
export const FOUNDER_PROVIDER_PREFIX = "gumroad:";
export const FOUNDER_PASS_MONTHS = 12;
export const GUMROAD_VERIFY_URL = "https://api.gumroad.com/v2/licenses/verify";

/** Upper-cases and trims a pasted key; null when it can't be a Gumroad key (letters, digits and dashes, 16 to 64 long). */
export function normalizeLicenseKey(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const key = raw.trim().toUpperCase().replace(/\s+/g, "");
  return /^[A-Z0-9-]{16,64}$/.test(key) ? key : null;
}

/** Twelve calendar months after `from` (UTC), clamped to the last day of a shorter month. */
export function passExpiry(from: Date, months: number = FOUNDER_PASS_MONTHS): Date {
  const d = new Date(from.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

export type LicenseCheck =
  | { status: "valid"; saleId: string | null }
  | { status: "invalid" }
  | { status: "revoked" }
  | { status: "unavailable" };

type FetchLike = (input: string, init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{ status: number; json(): Promise<unknown> }>;

interface GumroadPurchase {
  product_id?: unknown;
  refunded?: unknown;
  disputed?: unknown;
  dispute_won?: unknown;
  chargebacked?: unknown;
  sale_id?: unknown;
}

/**
 * Asks Gumroad whether a key belongs to our product and is still good. Gumroad answers 404 for an unknown key.
 * A refunded, charged-back or (unwon) disputed purchase is "revoked". Network errors, timeouts and 5xx answers are
 * "unavailable", which callers must treat as "try again later", never as "invalid" and never as "valid".
 * increment_uses_count is false: one-account binding is enforced in our own database, not by Gumroad's counter.
 */
export async function verifyGumroadLicense(input: { productId: string; licenseKey: string; fetch?: FetchLike; timeoutMs?: number }): Promise<LicenseCheck> {
  const doFetch: FetchLike = input.fetch ?? ((url, init) => fetch(url, init));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 6000);
  try {
    const body = new URLSearchParams({ product_id: input.productId, license_key: input.licenseKey, increment_uses_count: "false" }).toString();
    const res = await doFetch(GUMROAD_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body,
      signal: controller.signal,
    });
    if (res.status === 404 || res.status === 400) return { status: "invalid" };
    if (res.status !== 200) return { status: "unavailable" };
    const json = (await res.json()) as { success?: unknown; purchase?: GumroadPurchase };
    if (json.success !== true || !json.purchase) return { status: "invalid" };
    const p = json.purchase;
    // The key must belong to OUR product. (A key from any other Gumroad seller's product also verifies there.)
    if (p.product_id !== input.productId) return { status: "invalid" };
    if (p.refunded === true || p.chargebacked === true || (p.disputed === true && p.dispute_won !== true)) return { status: "revoked" };
    return { status: "valid", saleId: typeof p.sale_id === "string" ? p.sale_id : null };
  } catch {
    return { status: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
}
