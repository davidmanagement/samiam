import { err, ok, type Result } from "@samiam/shared";
import type { PlanId } from "./plans";

export * from "./plans";
export * from "./stripe";
export * from "./founder";

export interface CheckoutInput {
  userId: string;
  planId: PlanId;
  successUrl: string;
  cancelUrl: string;
}

/** Stripe, Paddle, Lemon Squeezy, etc. implement this. */
export interface PaymentsProvider {
  readonly id: string;
  createCheckoutSession(input: CheckoutInput): Promise<Result<{ url: string }>>;
  cancelSubscription(userId: string): Promise<Result<void>>;
}

export class DisabledPaymentsProvider implements PaymentsProvider {
  readonly id = "disabled";

  async createCheckoutSession(): Promise<Result<{ url: string }>> {
    return err("Payments are not enabled yet.");
  }

  async cancelSubscription(): Promise<Result<void>> {
    return ok(undefined);
  }
}

/** Creator marketplace split, in integer cents. feeBps = platform fee in basis points (2000 = 20%). */
export function splitMarketplaceRevenue(grossCents: number, feeBps: number): { platformFeeCents: number; creatorEarningsCents: number } {
  if (!Number.isInteger(grossCents) || grossCents < 0) throw new Error("grossCents must be a non-negative integer");
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 10000) throw new Error("feeBps must be between 0 and 10000");
  const platformFeeCents = Math.round((grossCents * feeBps) / 10000);
  return { platformFeeCents, creatorEarningsCents: grossCents - platformFeeCents };
}
