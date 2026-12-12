import { handleStripeWebhook, StripeClient } from "@samiam/payments";
import { getBackend } from "@/lib/server/backend";
import { billingConfig } from "@/lib/server/billing";

export const dynamic = "force-dynamic";

/** Stripe webhook: verifies the signature, then records the user's subscription (and so their plan). */
export async function POST(request: Request) {
  const backend = getBackend();
  const config = billingConfig(process.env, backend.billing !== null);
  // 503 makes Stripe retry later, once payments are configured.
  if (!config || !backend.billing) return Response.json({ received: false, error: "not_configured" }, { status: 503 });
  const billing = backend.billing;
  const payload = await request.text();
  const outcome = await handleStripeWebhook(payload, request.headers.get("stripe-signature"), {
    config,
    client: new StripeClient(config.secretKey),
    save: (record) => billing.saveSubscription(record),
  });
  return Response.json(outcome.body, { status: outcome.status, headers: { "Cache-Control": "no-store" } });
}
