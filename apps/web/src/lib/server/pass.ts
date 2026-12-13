import { createHash } from "node:crypto";
import { normalizeLicenseKey, passExpiry, verifyGumroadLicense, type LicenseCheck } from "@samiam/payments";
import type { PassAdmin } from "./backend/types";

/**
 * Founding Member Pass redemption (D-051). Order of events: normalize the pasted key, ask Gumroad whether it is a good
 * key for OUR product, then atomically bind it to this account for 12 months of Plus. Each step fails closed.
 */

type Env = Record<string, string | undefined>;

/** The Gumroad product id (from the license-key block of the product's content page). Unset = redemption is off. */
export function passProductId(env: Env): string | null {
  const id = (env.GUMROAD_FOUNDER_PRODUCT_ID ?? "").trim();
  return /^[A-Za-z0-9_=+/-]{6,64}$/.test(id) ? id : null;
}

export const hashKey = (normalizedKey: string): string => createHash("sha256").update(normalizedKey).digest("hex");

export interface RedeemDeps {
  passes: PassAdmin;
  productId: string;
  verify?: (licenseKey: string) => Promise<LicenseCheck>;
  now?: () => Date;
}

export type RedeemResult = { ok: true; message: string; expiresAt: string } | { ok: false; error: string };

const REFUNDED = "That purchase was refunded or disputed, so its key can't be used.";

export async function redeemPass(userId: string, rawKey: unknown, deps: RedeemDeps): Promise<RedeemResult> {
  const key = normalizeLicenseKey(rawKey);
  if (!key) return { ok: false, error: "That doesn't look like a license key. It is made of letters, numbers and dashes, like 1A2B3C4D-5E6F7A8B-9C0D1E2F-3A4B5C6D." };
  const verify = deps.verify ?? ((licenseKey: string) => verifyGumroadLicense({ productId: deps.productId, licenseKey }));
  const check = await verify(key);
  if (check.status === "invalid") return { ok: false, error: "We couldn't find that key. Please copy it exactly as it appears on your Gumroad receipt." };
  if (check.status === "revoked") return { ok: false, error: REFUNDED };
  if (check.status === "unavailable") return { ok: false, error: "We couldn't reach Gumroad just now. Nothing was used. Please try again in a few minutes." };
  const expiresAt = passExpiry((deps.now ?? (() => new Date()))()).toISOString();
  const outcome = await deps.passes.claim({ userId, keyHash: hashKey(key), licenseKey: key, expiresAt });
  switch (outcome) {
    case "ok":
      return { ok: true, expiresAt, message: "Welcome, founding member! Plus is active on your account until " + dateLabel(expiresAt) + "." };
    case "already-yours":
      return { ok: true, expiresAt, message: "That key is already active on your account." };
    case "taken":
      return { ok: false, error: "That key has already been used on another account. Each pass works for one account." };
    case "has-active":
      return { ok: false, error: "You already have an active Founding Member Pass. You can redeem another one after it ends." };
    case "revoked":
      return { ok: false, error: REFUNDED };
    default:
      return { ok: false, error: "We couldn't save your pass just now. Nothing was used. Please try again, or contact us if it keeps happening." };
  }
}

export const dateLabel = (iso: string): string => new Date(iso).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });

/** How often a live pass is re-checked with Gumroad for refunds and disputes. */
export const PASS_RECHECK_MS = 24 * 60 * 60 * 1000;
const lastLookup = new Map<string, number>();

/**
 * Re-checks a user's pass with Gumroad when the last check is over a day old, and ends it if the purchase was refunded,
 * disputed or charged back. Network trouble never removes access ("unavailable" leaves everything as it is).
 * An in-memory guard keeps this to one database lookup per user per ten minutes per server instance.
 */
export async function recheckPass(userId: string, deps: RedeemDeps & { nowMs?: number }): Promise<"unchanged" | "revoked"> {
  const nowMs = deps.nowMs ?? Date.now();
  const last = lastLookup.get(userId);
  if (last !== undefined && nowMs - last < 10 * 60 * 1000) return "unchanged";
  if (lastLookup.size > 5000) lastLookup.clear();
  lastLookup.set(userId, nowMs);
  const due = await deps.passes.due(userId, new Date(nowMs - PASS_RECHECK_MS).toISOString()).catch(() => null);
  if (!due) return "unchanged";
  const verify = deps.verify ?? ((licenseKey: string) => verifyGumroadLicense({ productId: deps.productId, licenseKey }));
  const check = await verify(due.licenseKey);
  if (check.status === "valid") {
    await deps.passes.touch(due.keyHash).catch(() => undefined);
    return "unchanged";
  }
  if (check.status === "revoked") {
    await deps.passes.revoke(due.keyHash).catch(() => undefined);
    return "revoked";
  }
  return "unchanged";
}

export function resetPassLookups(): void {
  lastLookup.clear();
}
