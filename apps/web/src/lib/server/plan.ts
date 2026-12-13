import { getPlan, type Plan } from "@samiam/payments";
import { getBackend, type AuthedContext } from "./backend";
import { billingConfig } from "./billing";
import { passProductId, recheckPass } from "./pass";

/** True when Founding Member Pass redemption can run (Gumroad product id set and the server can record passes). */
export function passesEnabled(): boolean {
  return Boolean(passProductId(process.env) && getBackend().passes);
}

/** The signed-in user's plan (Free if it can't be read). A live Founding Pass is re-checked with Gumroad about once a day. */
export async function planFor(ctx: AuthedContext): Promise<Plan> {
  const backend = getBackend();
  let id = await backend.data.getPlan(ctx).catch(() => "free" as const);
  const productId = passProductId(process.env);
  if (id !== "free" && productId && backend.passes) {
    const outcome = await recheckPass(ctx.user.id, { passes: backend.passes, productId }).catch(() => "unchanged" as const);
    if (outcome === "revoked") id = await backend.data.getPlan(ctx).catch(() => "free" as const);
  }
  return getPlan(id);
}

/** True when checkout can actually run (Stripe env vars set and subscriptions can be recorded). */
export function paymentsEnabled(): boolean {
  return billingConfig(process.env, getBackend().billing !== null) !== null;
}
