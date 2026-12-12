import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { defaultCharacterInput, defaultOutputSafety } from "@samiam/character-engine";
import type { ChatModelProvider, ChatStreamEvent } from "@samiam/ai-engine";
import {
  PLANS,
  PLAN_IDS,
  effectivePlanId,
  formatPrice,
  getPlan,
  handleStripeWebhook,
  mapStripeStatus,
  planForPrice,
  signStripePayload,
  stripeConfig,
  subscriptionRecordFrom,
  verifyStripeSignature,
  type StripeConfig,
  type StripeSubscription,
} from "@samiam/payments";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { makeTurnHelpers } from "../../apps/web/src/lib/server/ai";
import { createLocalBackend } from "../../apps/web/src/lib/server/backend/local";
import type { AuthedContext, Backend } from "../../apps/web/src/lib/server/backend/types";
import { baseUrl, billingConfig, handleCheckout, handlePortal } from "../../apps/web/src/lib/server/billing";
import { capFor, runChatTurn, type ChatDeps, type ChatEvent } from "../../apps/web/src/lib/server/chat";

const ENV = {
  STRIPE_SECRET_KEY: "sk_test_notreal123",
  STRIPE_WEBHOOK_SECRET: "whsec_notreal123",
  STRIPE_PRICE_PLUS: "price_plus123",
  STRIPE_PRICE_PRO: "price_pro123",
};
const config = stripeConfig(ENV) as StripeConfig;

describe("plan config (one file)", () => {
  it("has Free $0, Plus $9.99 and Pro $24.99 with growing allowances", () => {
    expect(PLAN_IDS).toEqual(["free", "plus", "pro"]);
    expect([PLANS.free, PLANS.plus, PLANS.pro].map((p) => formatPrice(p.monthlyPriceCents))).toEqual(["$0", "$9.99", "$24.99"]);
    expect(PLANS.free.limits.messagesPerDay).toBeLessThan(PLANS.plus.limits.messagesPerDay);
    expect(PLANS.plus.limits.messagesPerDay).toBeLessThan(PLANS.pro.limits.messagesPerDay);
    expect(PLANS.pro.limits.voiceCharsPerDay).toBe(3000);
    expect(getPlan("nonsense").id).toBe("free");
  });

  it("keeps worst-case gross margin of paid plans at 50% or better (AI budget + voice + Stripe fees)", () => {
    const VOICE_USD_PER_1K_CHARS = 0.04; // ElevenLabs API list price for Flash, Dec 12, 2026
    for (const p of [PLANS.plus, PLANS.pro]) {
      const price = p.monthlyPriceCents / 100;
      const stripe = price * (0.029 + 0.007) + 0.3;
      const ai = p.limits.monthlyAiBudgetUsd;
      const voice = ((p.limits.voiceCharsPerDay * 30) / 1000) * VOICE_USD_PER_1K_CHARS;
      expect((price - stripe - ai - voice) / price).toBeGreaterThanOrEqual(0.5);
    }
  });

  it("the effective plan is the best entitled subscription", () => {
    expect(effectivePlanId([])).toBe("free");
    expect(effectivePlanId([{ plan: "plus", status: "active" }])).toBe("plus");
    expect(effectivePlanId([{ plan: "plus", status: "past_due" }])).toBe("plus");
    expect(effectivePlanId([{ plan: "pro", status: "canceled" }, { plan: "plus", status: "trialing" }])).toBe("plus");
    expect(effectivePlanId([{ plan: "plus", status: "active" }, { plan: "pro", status: "active" }])).toBe("pro");
    expect(effectivePlanId([{ plan: "pro", status: "incomplete" }])).toBe("free");
  });
});

describe("Stripe config and mapping", () => {
  it("is off unless every env var is present and well-formed", () => {
    expect(stripeConfig({})).toBeNull();
    expect(stripeConfig({ ...ENV, STRIPE_PRICE_PRO: "" })).toBeNull();
    expect(stripeConfig({ ...ENV, STRIPE_SECRET_KEY: "pk_test_x" })).toBeNull();
    expect(stripeConfig({ ...ENV, STRIPE_WEBHOOK_SECRET: "nope" })).toBeNull();
    expect(config).toMatchObject({ testMode: true, prices: { plus: "price_plus123", pro: "price_pro123" } });
    expect(stripeConfig({ ...ENV, STRIPE_SECRET_KEY: "sk_live_x" })?.testMode).toBe(false);
    // Supabase without the service role key can't record subscriptions, so payments stay off.
    expect(billingConfig(ENV, false)).toBeNull();
    expect(billingConfig(ENV, true)).not.toBeNull();
  });

  it("maps prices and statuses", () => {
    expect(planForPrice(config, "price_plus123")).toBe("plus");
    expect(planForPrice(config, "price_pro123")).toBe("pro");
    expect(planForPrice(config, "price_other")).toBeNull();
    expect(mapStripeStatus("unpaid")).toBe("past_due");
    expect(mapStripeStatus("incomplete_expired")).toBe("canceled");
    expect(mapStripeStatus("paused")).toBe("canceled");
  });

  it("reads period end from the subscription or its item (newer API versions)", () => {
    const sub: StripeSubscription = { id: "sub_1", customer: "cus_1", status: "active", metadata: { user_id: "u1" }, items: { data: [{ price: { id: "price_pro123" }, current_period_end: 1800000000 }] } };
    expect(subscriptionRecordFrom(sub, config)).toEqual({
      userId: "u1",
      plan: "pro",
      status: "active",
      providerRef: "sub_1",
      customerRef: "cus_1",
      priceId: "price_pro123",
      currentPeriodEnd: new Date(1800000000 * 1000).toISOString(),
    });
    expect(subscriptionRecordFrom({ ...sub, metadata: {} }, config)).toBeNull();
    expect(subscriptionRecordFrom({ ...sub, metadata: {} }, config, "u2")?.userId).toBe("u2");
  });
});

describe("Stripe webhook signatures", () => {
  it("accepts a valid signature and rejects tampering, wrong secrets and stale timestamps", async () => {
    const payload = JSON.stringify({ id: "evt_1" });
    const now = 1_800_000_000;
    const header = await signStripePayload(payload, ENV.STRIPE_WEBHOOK_SECRET, now);
    expect(await verifyStripeSignature(payload, header, ENV.STRIPE_WEBHOOK_SECRET, now)).toBe(true);
    expect(await verifyStripeSignature(payload + " ", header, ENV.STRIPE_WEBHOOK_SECRET, now)).toBe(false);
    expect(await verifyStripeSignature(payload, header, "whsec_other", now)).toBe(false);
    expect(await verifyStripeSignature(payload, header, ENV.STRIPE_WEBHOOK_SECRET, now + 301)).toBe(false);
    expect(await verifyStripeSignature(payload, null, ENV.STRIPE_WEBHOOK_SECRET, now)).toBe(false);
    expect(await verifyStripeSignature(payload, "t=abc,v1=", ENV.STRIPE_WEBHOOK_SECRET, now)).toBe(false);
  });
});

async function signUp(backend: Backend, email: string): Promise<AuthedContext> {
  const up = await backend.auth.signUp({ email, password: "correct horse battery", displayName: email.split("@")[0] });
  if (!up.ok || up.value.status !== "signed-in") throw new Error("signup failed");
  const user = await backend.auth.getUser(up.value.tokens);
  return { user: user!, tokens: up.value.tokens };
}

describe("webhook updates the user's plan (local backend)", () => {
  const backend = createLocalBackend(path.join(mkdtempSync(path.join(os.tmpdir(), "samiam-billing-")), "db.json"));
  let ctx: AuthedContext;
  beforeAll(async () => {
    ctx = await signUp(backend, "billing-a@example.com");
  });

  const sub = (status: string, price = "price_plus123"): StripeSubscription => ({
    id: "sub_123",
    customer: "cus_123",
    status,
    metadata: { user_id: ctx.user.id },
    items: { data: [{ price: { id: price } }] },
    current_period_end: 1_900_000_000,
  });

  async function deliver(type: string, object: unknown, retrieve = vi.fn(async () => sub("active"))) {
    const payload = JSON.stringify({ id: "evt_" + Math.random(), type, data: { object } });
    const sig = await signStripePayload(payload, ENV.STRIPE_WEBHOOK_SECRET);
    return handleStripeWebhook(payload, sig, { config, client: { retrieveSubscription: retrieve }, save: (r) => backend.billing!.saveSubscription(r) });
  }

  it("starts on Free", async () => {
    expect(await backend.data.getPlan(ctx)).toBe("free");
    expect(await backend.data.getSubscription(ctx)).toBeNull();
  });

  it("checkout.session.completed re-reads the subscription from Stripe and upgrades", async () => {
    const retrieve = vi.fn(async () => sub("active"));
    const out = await deliver("checkout.session.completed", { mode: "subscription", subscription: "sub_123", client_reference_id: ctx.user.id }, retrieve);
    expect(out).toEqual({ status: 200, body: { received: true, plan: "plus" } });
    expect(retrieve).toHaveBeenCalledWith("sub_123");
    expect(await backend.data.getPlan(ctx)).toBe("plus");
    expect(await backend.data.getSubscription(ctx)).toMatchObject({ plan: "plus", status: "active", customerRef: "cus_123" });
  });

  it("subscription updates change the plan in place (no duplicates), and deletion returns to Free", async () => {
    await deliver("customer.subscription.updated", sub("active", "price_pro123"));
    expect(await backend.data.getPlan(ctx)).toBe("pro");
    await deliver("customer.subscription.updated", sub("past_due", "price_pro123"));
    expect(await backend.data.getPlan(ctx)).toBe("pro");
    await deliver("customer.subscription.deleted", sub("canceled", "price_pro123"));
    expect(await backend.data.getPlan(ctx)).toBe("free");
    expect(await backend.data.getSubscription(ctx)).toMatchObject({ status: "canceled", customerRef: "cus_123" });
  });

  it("rejects bad signatures and ignores unrelated events and unknown prices", async () => {
    const payload = JSON.stringify({ id: "evt_x", type: "customer.subscription.updated", data: { object: sub("active", "price_pro123") } });
    const save = vi.fn(async () => undefined);
    const bad = await handleStripeWebhook(payload, "t=1,v1=00", { config, client: { retrieveSubscription: vi.fn() }, save });
    expect(bad.status).toBe(400);
    expect(save).not.toHaveBeenCalled();
    expect((await deliver("invoice.paid", {})).body.ignored).toBe("invoice.paid");
    expect((await deliver("customer.subscription.updated", sub("active", "price_unknown"))).body.ignored).toBe("unknown_price_or_user");
    expect((await deliver("checkout.session.completed", { mode: "payment" })).body.ignored).toBe("not_subscription");
  });

  it("asks Stripe to retry when Stripe or the database fails", async () => {
    const down = vi.fn(async () => {
      throw new Error("down");
    });
    expect((await deliver("checkout.session.completed", { mode: "subscription", subscription: "sub_123" }, down)).status).toBe(502);
    const payload = JSON.stringify({ id: "evt_y", type: "customer.subscription.updated", data: { object: sub("active") } });
    const sig = await signStripePayload(payload, ENV.STRIPE_WEBHOOK_SECRET);
    const failing = await handleStripeWebhook(payload, sig, {
      config,
      client: { retrieveSubscription: vi.fn() },
      save: async () => {
        throw new Error("db");
      },
    });
    expect(failing.status).toBe(500);
  });
});

describe("checkout and portal routes", () => {
  const form = (fields: Record<string, string>, headers: Record<string, string> = {}) => {
    const body = new URLSearchParams(fields);
    return new Request("https://samiam.example/api/billing/checkout", {
      method: "POST",
      headers: { host: "samiam.example", "Content-Type": "application/x-www-form-urlencoded", ...headers },
      body,
    });
  };
  const ctx = { user: { id: "u1", email: "u1@example.com" }, tokens: { accessToken: "t" } } as unknown as AuthedContext;
  const client = () => ({
    createCheckoutSession: vi.fn(async () => ({ id: "cs_1", url: "https://checkout.stripe.com/c/cs_1" })),
    createPortalSession: vi.fn(async () => ({ id: "bps_1", url: "https://billing.stripe.com/p/1" })),
  });
  const env = { NEXT_PUBLIC_SITE_URL: "https://samiam.example" };

  it("shows 'coming soon' when payments aren't configured, and sends guests to sign up", async () => {
    const c = client();
    let res = await handleCheckout(form({ plan: "plus" }), { getContext: async () => ctx, getSubscription: async () => null, config: null, client: c, env });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://samiam.example/pricing?billing=soon");
    res = await handleCheckout(form({ plan: "pro" }), { getContext: async () => null, getSubscription: async () => null, config, client: c, env });
    expect(res.headers.get("location")).toBe("https://samiam.example/signup?plan=pro");
    res = await handleCheckout(form({ plan: "free" }), { getContext: async () => ctx, getSubscription: async () => null, config, client: c, env });
    expect(res.headers.get("location")).toBe("https://samiam.example/pricing");
    expect(c.createCheckoutSession).not.toHaveBeenCalled();
  });

  it("creates a subscription Checkout Session tied to the user", async () => {
    const c = client();
    const res = await handleCheckout(form({ plan: "pro" }), { getContext: async () => ctx, getSubscription: async () => null, config, client: c, env });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://checkout.stripe.com/c/cs_1");
    expect(c.createCheckoutSession).toHaveBeenCalledWith({
      priceId: "price_pro123",
      userId: "u1",
      email: "u1@example.com",
      customerId: null,
      successUrl: "https://samiam.example/settings?billing=success#plan",
      cancelUrl: "https://samiam.example/pricing?billing=canceled",
    });
  });

  it("sends existing subscribers to the portal instead of a second subscription", async () => {
    const c = client();
    const existing = { plan: "plus" as const, status: "active" as const, customerRef: "cus_9", currentPeriodEnd: null };
    const res = await handleCheckout(form({ plan: "pro" }), { getContext: async () => ctx, getSubscription: async () => existing, config, client: c, env });
    expect(res.headers.get("location")).toBe("https://billing.stripe.com/p/1");
    expect(c.createCheckoutSession).not.toHaveBeenCalled();
    const portal = await handlePortal(form({}), { getContext: async () => ctx, getSubscription: async () => existing, config, client: c, env });
    expect(portal.headers.get("location")).toBe("https://billing.stripe.com/p/1");
    expect(c.createPortalSession).toHaveBeenLastCalledWith({ customerId: "cus_9", returnUrl: "https://samiam.example/settings#plan" });
  });

  it("rejects cross-origin posts and reports Stripe errors gently", async () => {
    const c = client();
    const res = await handleCheckout(form({ plan: "plus" }, { origin: "https://evil.example" }), { getContext: async () => ctx, getSubscription: async () => null, config, client: c, env });
    expect(res.status).toBe(403);
    c.createCheckoutSession.mockRejectedValueOnce(new Error("stripe down"));
    const err = await handleCheckout(form({ plan: "plus" }), { getContext: async () => ctx, getSubscription: async () => null, config, client: c, env });
    expect(err.headers.get("location")).toBe("https://samiam.example/settings?billing=error#plan");
  });

  it("builds redirect URLs from the request when NEXT_PUBLIC_SITE_URL is unset", () => {
    const req = new Request("http://internal/api", { headers: { "x-forwarded-host": "samiam-gamma.vercel.app", "x-forwarded-proto": "https" } });
    expect(baseUrl(req, {})).toBe("https://samiam-gamma.vercel.app");
  });
});

class RealishProvider implements ChatModelProvider {
  readonly id = "openai";
  readonly model = "gpt-6-luna";
  readonly pricing = { inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.5 };
  readonly isStandIn = false;
  calls = 0;
  async *stream(): AsyncGenerator<ChatStreamEvent> {
    this.calls++;
    yield { type: "delta", text: "A real reply." };
    yield { type: "done", usage: { inputTokens: 1500, outputTokens: 200 }, model: this.model };
  }
  async generate() {
    return { content: "[]", usage: { inputTokens: 0, outputTokens: 0 }, provider: this.id, model: this.model };
  }
}

describe("plan limits in chat turns (server-side)", () => {
  const backend = createLocalBackend(path.join(mkdtempSync(path.join(os.tmpdir(), "samiam-plan-")), "db.json"));
  const deps = (provider: ChatModelProvider, o: Partial<ChatDeps> = {}): ChatDeps => ({
    backend,
    provider,
    helpers: makeTurnHelpers(provider),
    outputSafety: defaultOutputSafety,
    budgetTokens: 3000,
    globalCap: 1000,
    monthlyBudgetUsd: 10,
    ...o,
  });
  async function conv(ctx: AuthedContext) {
    const c = await backend.data.createCharacter(ctx, { ...defaultCharacterInput(), name: "Mara", background: "A lighthouse keeper.", fictionalConfirmed: true });
    if (!c.ok) throw new Error(c.error);
    const v = await backend.data.createConversation(ctx, c.value.id);
    if (!v.ok) throw new Error(v.error);
    return v.value.id;
  }
  async function turn(ctx: AuthedContext, id: string, d: ChatDeps) {
    const out: ChatEvent[] = [];
    for await (const e of runChatTurn(ctx, id, "Hello there", d)) out.push(e);
    return out;
  }

  it("capFor takes the lowest of plan, env ceiling and personal limit", () => {
    const user = (cap: number | null) => ({ user: { dailyMessageCap: cap } }) as unknown as AuthedContext;
    expect(capFor(user(null), 1000, PLANS.free)).toBe(PLANS.free.limits.messagesPerDay);
    expect(capFor(user(null), 10, PLANS.pro)).toBe(10);
    expect(capFor(user(5), 1000, PLANS.plus)).toBe(5);
    expect(capFor(user(999), 1000, PLANS.plus)).toBe(PLANS.plus.limits.messagesPerDay);
  });

  it("Free users hit the Free daily allowance; upgrading raises it immediately", async () => {
    const ctx = await signUp(backend, "plan-free@example.com");
    const id = await conv(ctx);
    const p = new RealishProvider();
    // Use the env ceiling to keep the test short: 2 replies a day.
    expect((await turn(ctx, id, deps(p, { globalCap: 2 }))).some((e) => e.type === "done")).toBe(true);
    expect((await turn(ctx, id, deps(p, { globalCap: 2 }))).some((e) => e.type === "done")).toBe(true);
    const blocked = await turn(ctx, id, deps(p, { globalCap: 2 }));
    expect(blocked[0]).toMatchObject({ type: "limit", cap: 2 });

    await backend.billing!.saveSubscription({ userId: ctx.user.id, plan: "pro", status: "active", providerRef: "sub_p", customerRef: "cus_p", priceId: "price_pro123", currentPeriodEnd: null });
    expect(await backend.data.getPlan(ctx)).toBe("pro");
    const again = await turn(ctx, id, deps(p));
    expect(again.some((e) => e.type === "done")).toBe(true);
    expect(again.find((e) => e.type === "accepted")).toMatchObject({ cap: PLANS.pro.limits.messagesPerDay });
  });

  it("stops real AI once the user's own monthly AI allowance is used, without calling the provider", async () => {
    const ctx = await signUp(backend, "plan-allowance@example.com");
    const id = await conv(ctx);
    // Each turn costs about $0.00025; a tiny allowance is reached after one turn.
    const tiny = { ...PLANS.free.limits, monthlyAiBudgetUsd: 0.0001 };
    const orig = PLANS.free.limits;
    PLANS.free.limits = tiny;
    try {
      const p = new RealishProvider();
      expect((await turn(ctx, id, deps(p))).some((e) => e.type === "done")).toBe(true);
      const calls = p.calls;
      const second = await turn(ctx, id, deps(p));
      expect(second[0].type).toBe("limit");
      expect((second[0] as { message: string }).message).toMatch(/AI allowance on the Free plan/);
      expect(p.calls).toBe(calls);
    } finally {
      PLANS.free.limits = orig;
    }
  });
});
