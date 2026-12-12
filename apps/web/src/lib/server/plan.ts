import { getPlan, type Plan } from "@samiam/payments";
import { getBackend, type AuthedContext } from "./backend";
import { billingConfig } from "./billing";

/** The signed-in user's plan (Free if it can't be read). */
export async function planFor(ctx: AuthedContext): Promise<Plan> {
  return getPlan(await getBackend().data.getPlan(ctx).catch(() => "free"));
}

/** True when checkout can actually run (Stripe env vars set and subscriptions can be recorded). */
export function paymentsEnabled(): boolean {
  return billingConfig(process.env, getBackend().billing !== null) !== null;
}
