/**
 * SamIAm plans: the ONE place prices and allowances live (D-037). Change a number here and the pricing page,
 * the server-side limits and the checkout all follow. Stripe prices are matched by the price IDs set in env
 * (STRIPE_PRICE_PLUS, STRIPE_PRICE_PRO), so a price change here must be mirrored by a new Stripe price.
 */
export type PlanId = "free" | "plus" | "pro";

export const PLAN_IDS: readonly PlanId[] = ["free", "plus", "pro"];
export const PAID_PLAN_IDS: readonly PlanId[] = ["plus", "pro"];

export interface PlanLimits {
  /** AI replies per user per UTC day. */
  messagesPerDay: number;
  /** Read-aloud characters per user per UTC day (ElevenLabs). */
  voiceCharsPerDay: number;
  /** Per-user ceiling on estimated AI model cost per UTC calendar month, in USD (protects gross margin). */
  monthlyAiBudgetUsd: number;
}

export interface Plan {
  id: PlanId;
  name: string;
  /** Monthly price in US cents. */
  monthlyPriceCents: number;
  tagline: string;
  features: string[];
  limits: PlanLimits;
  /** Env var holding this plan's Stripe price ID (paid plans only). */
  stripePriceEnv?: "STRIPE_PRICE_PLUS" | "STRIPE_PRICE_PRO";
  highlight?: boolean;
}

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    monthlyPriceCents: 0,
    tagline: "Meet SamIAm. No card needed.",
    features: ["25 AI replies a day", "Create up to 20 characters", "Memory you can view and delete", "A taste of AI voice read-aloud (300 characters a day)"],
    limits: { messagesPerDay: 25, voiceCharsPerDay: 300, monthlyAiBudgetUsd: 0.3 },
  },
  plus: {
    id: "plus",
    name: "Plus",
    monthlyPriceCents: 999,
    tagline: "For regular conversations.",
    features: ["150 AI replies a day", "AI voice read-aloud (1,500 characters a day)", "Everything in Free", "Cancel anytime"],
    limits: { messagesPerDay: 150, voiceCharsPerDay: 1500, monthlyAiBudgetUsd: 2.5 },
    stripePriceEnv: "STRIPE_PRICE_PLUS",
    highlight: true,
  },
  pro: {
    id: "pro",
    name: "Pro",
    monthlyPriceCents: 2499,
    tagline: "For daily companions and creators.",
    features: ["500 AI replies a day", "AI voice read-aloud (3,000 characters a day)", "Everything in Plus", "First access to new voice and avatar features"],
    limits: { messagesPerDay: 500, voiceCharsPerDay: 3000, monthlyAiBudgetUsd: 6 },
    stripePriceEnv: "STRIPE_PRICE_PRO",
  },
};

export function isPlanId(value: unknown): value is PlanId {
  return value === "free" || value === "plus" || value === "pro";
}

export function getPlan(id: unknown): Plan {
  return isPlanId(id) ? PLANS[id] : PLANS.free;
}

export function formatPrice(cents: number): string {
  if (cents === 0) return "$0";
  return "$" + (cents / 100).toFixed(2);
}

/** Subscription statuses as stored in the database (public.subscription_status). */
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled" | "incomplete";

export interface SubscriptionRecord {
  userId: string;
  plan: PlanId;
  status: SubscriptionStatus;
  /** Stripe subscription ID (sub_...). */
  providerRef: string;
  /** Stripe customer ID (cus_...). */
  customerRef: string | null;
  priceId: string | null;
  /** ISO time, or null if unknown. */
  currentPeriodEnd: string | null;
}

/** Statuses that keep paid features on. past_due stays on while Stripe retries the card (its dunning window). */
export const ENTITLED_STATUSES: readonly SubscriptionStatus[] = ["active", "trialing", "past_due"];

/**
 * The plan a user is entitled to from their subscription rows: the best plan among entitled subscriptions,
 * otherwise Free. Mirrors public.current_plan() (migrations 0007 and 0009): a Founding Pass row
 * (providerRef "gumroad:...") counts only until its current_period_end.
 */
export function effectivePlanId(
  subs: (Pick<SubscriptionRecord, "plan" | "status"> & Partial<Pick<SubscriptionRecord, "providerRef" | "currentPeriodEnd">>)[],
  now: Date = new Date(),
): PlanId {
  let best: PlanId = "free";
  for (const s of subs) {
    if (!ENTITLED_STATUSES.includes(s.status)) continue;
    if (s.providerRef?.startsWith("gumroad:") && !(s.currentPeriodEnd && new Date(s.currentPeriodEnd).getTime() > now.getTime())) continue;
    if (s.plan === "pro") return "pro";
    if (s.plan === "plus") best = "plus";
  }
  return best;
}
