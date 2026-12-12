import { ENTITLED_STATUSES, isPlanId, stripeConfig, StripeClient, type StripeConfig } from "@samiam/payments";
import type { AuthedContext, SubscriptionSummary } from "./backend/types";

type Env = Record<string, string | undefined>;

/**
 * Payments are on only when all Stripe env vars are set AND the server can record subscriptions
 * (Supabase needs SUPABASE_SERVICE_ROLE_KEY). Otherwise upgrade buttons show "Coming soon".
 */
export function billingConfig(env: Env, canSaveSubscriptions: boolean): StripeConfig | null {
  if (!canSaveSubscriptions) return null;
  return stripeConfig(env);
}

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Absolute base URL for Stripe redirects: NEXT_PUBLIC_SITE_URL, else the request's own origin. */
export function baseUrl(request: Request, env: Env): string {
  const configured = env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (configured && /^https?:\/\//.test(configured)) return configured;
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return proto + "://" + host;
}

const redirect = (to: string) => new Response(null, { status: 303, headers: { Location: to, "Cache-Control": "no-store" } });

export interface BillingDeps {
  getContext: () => Promise<AuthedContext | null>;
  getSubscription: (ctx: AuthedContext) => Promise<SubscriptionSummary | null>;
  config: StripeConfig | null;
  client?: Pick<StripeClient, "createCheckoutSession" | "createPortalSession">;
  env?: Env;
}

const hasLiveSubscription = (s: SubscriptionSummary | null) => Boolean(s && s.customerRef && ENTITLED_STATUSES.includes(s.status) && s.plan !== "free");

/** POST /api/billing/checkout (form field "plan"): sends the user to Stripe Checkout for that plan. */
export async function handleCheckout(request: Request, deps: BillingDeps): Promise<Response> {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const env = deps.env ?? process.env;
  const base = baseUrl(request, env);
  let plan: unknown = null;
  try {
    const form = await request.formData();
    plan = form.get("plan");
  } catch {
    plan = null;
  }
  if (!isPlanId(plan) || plan === "free") return redirect(base + "/pricing");
  const ctx = await deps.getContext();
  if (!ctx) return redirect(base + "/signup?plan=" + plan);
  if (!deps.config) return redirect(base + "/pricing?billing=soon");
  const client = deps.client ?? new StripeClient(deps.config.secretKey);
  const existing = await deps.getSubscription(ctx).catch(() => null);
  try {
    // Already subscribed: plan changes and cancellations happen in Stripe's customer portal, never a second subscription.
    if (hasLiveSubscription(existing)) {
      const portal = await client.createPortalSession({ customerId: existing!.customerRef!, returnUrl: base + "/settings#plan" });
      return redirect(portal.url);
    }
    const session = await client.createCheckoutSession({
      priceId: deps.config.prices[plan],
      userId: ctx.user.id,
      email: ctx.user.email,
      customerId: existing?.customerRef ?? null,
      successUrl: base + "/settings?billing=success#plan",
      cancelUrl: base + "/pricing?billing=canceled",
    });
    return redirect(session.url);
  } catch {
    return redirect(base + "/settings?billing=error#plan");
  }
}

/** POST /api/billing/portal: opens Stripe's customer portal (change plan, update card, cancel, invoices). */
export async function handlePortal(request: Request, deps: BillingDeps): Promise<Response> {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden." }, { status: 403 });
  const env = deps.env ?? process.env;
  const base = baseUrl(request, env);
  const ctx = await deps.getContext();
  if (!ctx) return redirect(base + "/login");
  if (!deps.config) return redirect(base + "/pricing?billing=soon");
  const sub = await deps.getSubscription(ctx).catch(() => null);
  if (!sub?.customerRef) return redirect(base + "/pricing");
  const client = deps.client ?? new StripeClient(deps.config.secretKey);
  try {
    const portal = await client.createPortalSession({ customerId: sub.customerRef, returnUrl: base + "/settings#plan" });
    return redirect(portal.url);
  } catch {
    return redirect(base + "/settings?billing=error#plan");
  }
}
