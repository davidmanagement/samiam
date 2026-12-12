import type { PlanId, SubscriptionRecord, SubscriptionStatus } from "./plans";
import { PAID_PLAN_IDS, PLANS } from "./plans";

type Env = Record<string, string | undefined>;
type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Stripe settings from env. null = payments not configured, so upgrade buttons show "Coming soon". */
export interface StripeConfig {
  secretKey: string;
  webhookSecret: string;
  prices: Record<"plus" | "pro", string>;
  /** True for sk_test_ keys (Stripe test mode). */
  testMode: boolean;
}

export function stripeConfig(env: Env): StripeConfig | null {
  const secretKey = env.STRIPE_SECRET_KEY?.trim();
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET?.trim();
  const plus = env.STRIPE_PRICE_PLUS?.trim();
  const pro = env.STRIPE_PRICE_PRO?.trim();
  if (!secretKey || !webhookSecret || !plus || !pro) return null;
  if (!/^(sk|rk)_(test|live)_/.test(secretKey) || !webhookSecret.startsWith("whsec_")) return null;
  if (!plus.startsWith("price_") || !pro.startsWith("price_")) return null;
  return { secretKey, webhookSecret, prices: { plus, pro }, testMode: secretKey.includes("_test_") };
}

export function planForPrice(config: Pick<StripeConfig, "prices">, priceId: string | null | undefined): PlanId | null {
  if (!priceId) return null;
  for (const id of PAID_PLAN_IDS) {
    if (id !== "free" && config.prices[id as "plus" | "pro"] === priceId) return id;
  }
  return null;
}

/** application/x-www-form-urlencoded with Stripe's bracket notation for nested keys. */
export function formEncode(params: Record<string, string | number | boolean | null | undefined>): string {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) out.append(k, String(v));
  return out.toString();
}

export class StripeError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "StripeError";
  }
}

/** A minimal Stripe REST client (no SDK). Errors never include the key. */
export class StripeClient {
  private readonly fetchImpl: FetchLike;
  constructor(private readonly secretKey: string, fetchImpl?: FetchLike, private readonly baseUrl = "https://api.stripe.com/v1") {
    this.fetchImpl = fetchImpl ?? ((input, init) => fetch(input, init));
  }

  private async call<T>(method: "GET" | "POST", path: string, params?: Record<string, string | number | boolean | null | undefined>, idempotencyKey?: string): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchImpl(this.baseUrl + path, {
        method,
        headers: {
          Authorization: "Bearer " + this.secretKey,
          ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
          ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
        },
        body: method === "POST" && params ? formEncode(params) : undefined,
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new StripeError("Could not reach Stripe.");
    }
    const json = (await res.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
    if (!res.ok || !json) throw new StripeError("Stripe request failed (HTTP " + res.status + ").", res.status);
    return json;
  }

  createCheckoutSession(input: { priceId: string; userId: string; email: string; customerId?: string | null; successUrl: string; cancelUrl: string }) {
    return this.call<{ id: string; url: string }>("POST", "/checkout/sessions", {
      mode: "subscription",
      "line_items[0][price]": input.priceId,
      "line_items[0][quantity]": 1,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      client_reference_id: input.userId,
      ...(input.customerId ? { customer: input.customerId } : { customer_email: input.email }),
      "metadata[user_id]": input.userId,
      "subscription_data[metadata][user_id]": input.userId,
      allow_promotion_codes: true,
    });
  }

  createPortalSession(input: { customerId: string; returnUrl: string }) {
    return this.call<{ id: string; url: string }>("POST", "/billing_portal/sessions", { customer: input.customerId, return_url: input.returnUrl });
  }

  retrieveSubscription(id: string) {
    return this.call<StripeSubscription>("GET", "/subscriptions/" + encodeURIComponent(id));
  }
}

// ---------- Webhooks ----------

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(payload)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Computes a Stripe-Signature header for a payload (used by tests and local tooling). */
export async function signStripePayload(payload: string, secret: string, timestamp = Math.floor(Date.now() / 1000)): Promise<string> {
  return "t=" + timestamp + ",v1=" + (await hmacSha256Hex(secret, timestamp + "." + payload));
}

/** Verifies the Stripe-Signature header (HMAC-SHA256 over "t.payload"), with a 5-minute replay tolerance. */
export async function verifyStripeSignature(payload: string, header: string | null, secret: string, nowSeconds = Math.floor(Date.now() / 1000), toleranceSeconds = 300): Promise<boolean> {
  if (!header) return false;
  let t: number | null = null;
  const v1: string[] = [];
  for (const part of header.split(",")) {
    const [k, v] = part.split("=", 2).map((s) => s?.trim());
    if (k === "t" && v && /^\d+$/.test(v)) t = Number(v);
    if (k === "v1" && v) v1.push(v);
  }
  if (t === null || v1.length === 0) return false;
  if (Math.abs(nowSeconds - t) > toleranceSeconds) return false;
  const expected = await hmacSha256Hex(secret, t + "." + payload);
  return v1.some((sig) => safeEqual(sig, expected));
}

export interface StripeSubscription {
  id: string;
  object?: "subscription";
  customer: string | { id: string };
  status: string;
  metadata?: Record<string, string>;
  current_period_end?: number;
  items?: { data?: { price?: { id?: string }; current_period_end?: number }[] };
}

export interface StripeEvent {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

export function mapStripeStatus(status: string): SubscriptionStatus {
  switch (status) {
    case "active":
    case "trialing":
    case "past_due":
    case "canceled":
    case "incomplete":
      return status;
    case "unpaid":
      return "past_due";
    default:
      // incomplete_expired, paused and anything new: no paid features.
      return "canceled";
  }
}

/** Turns a Stripe subscription into our record. null = not one of our prices or no user to attach it to. */
export function subscriptionRecordFrom(sub: StripeSubscription, config: Pick<StripeConfig, "prices">, fallbackUserId?: string | null): SubscriptionRecord | null {
  const item = sub.items?.data?.[0];
  const priceId = item?.price?.id ?? null;
  const plan = planForPrice(config, priceId);
  const userId = sub.metadata?.user_id || fallbackUserId || null;
  if (!plan || !userId) return null;
  const periodEnd = sub.current_period_end ?? item?.current_period_end;
  return {
    userId,
    plan,
    status: mapStripeStatus(sub.status),
    providerRef: sub.id,
    customerRef: typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? null,
    priceId,
    currentPeriodEnd: typeof periodEnd === "number" ? new Date(periodEnd * 1000).toISOString() : null,
  };
}

export const HANDLED_STRIPE_EVENTS = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
] as const;

export type WebhookOutcome = { status: number; body: { received: boolean; error?: string; ignored?: string; plan?: PlanId } };

/**
 * Handles a Stripe webhook request body: verifies the signature, then writes the subscription through `save`.
 * Checkout completion re-reads the subscription from Stripe so the stored state is always Stripe's latest.
 */
export async function handleStripeWebhook(
  payload: string,
  signature: string | null,
  deps: { config: StripeConfig; client: Pick<StripeClient, "retrieveSubscription">; save: (record: SubscriptionRecord) => Promise<void>; nowSeconds?: number },
): Promise<WebhookOutcome> {
  if (!(await verifyStripeSignature(payload, signature, deps.config.webhookSecret, deps.nowSeconds))) {
    return { status: 400, body: { received: false, error: "invalid_signature" } };
  }
  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return { status: 400, body: { received: false, error: "invalid_payload" } };
  }
  const obj = event?.data?.object ?? {};
  let sub: StripeSubscription | null = null;
  let fallbackUser: string | null = null;
  if (event.type === "checkout.session.completed") {
    if (obj.mode !== "subscription" || typeof obj.subscription !== "string") return { status: 200, body: { received: true, ignored: "not_subscription" } };
    fallbackUser = typeof obj.client_reference_id === "string" ? obj.client_reference_id : null;
    try {
      sub = await deps.client.retrieveSubscription(obj.subscription);
    } catch {
      // Stripe retries webhooks that fail, so a transient error is safe to surface.
      return { status: 502, body: { received: false, error: "stripe_unavailable" } };
    }
  } else if ((HANDLED_STRIPE_EVENTS as readonly string[]).includes(event.type)) {
    sub = obj as unknown as StripeSubscription;
  } else {
    return { status: 200, body: { received: true, ignored: event.type } };
  }
  const record = subscriptionRecordFrom(sub, deps.config, fallbackUser);
  if (!record) return { status: 200, body: { received: true, ignored: "unknown_price_or_user" } };
  try {
    await deps.save(record);
  } catch {
    return { status: 500, body: { received: false, error: "save_failed" } };
  }
  return { status: 200, body: { received: true, plan: record.plan } };
}

/** Re-exported for UI convenience. */
export { PLANS };
