import type { Metadata } from "next";
import { PlanCards } from "@/components/plan-cards";
import { FounderPass } from "@/components/founder-pass";
import { SiteShell } from "@/components/site-shell";
import { founderPassUrl } from "@/lib/founder";
import { getCurrentContext } from "@/lib/server/session";
import { paymentsEnabled, planFor } from "@/lib/server/plan";

export const metadata: Metadata = {
  title: "Pricing",
  description: "SamIAm plans: Free, Plus at $9.99 a month and Pro at $24.99 a month. Every character is clearly labeled as AI.",
  alternates: { canonical: "/pricing" },
};

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ billing?: string }> }) {
  const { billing } = await searchParams;
  const ctx = await getCurrentContext();
  const current = ctx ? (await planFor(ctx)).id : null;
  const paymentsOn = paymentsEnabled();
  const founderUrl = founderPassUrl(process.env);
  return (
    <SiteShell signedIn={Boolean(ctx)}>
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="font-display text-5xl tracking-tight">Simple, honest pricing</h1>
        <p className="mt-4 text-lg text-muted">Start free. Upgrade when you want more conversations and more voice. Cancel anytime.</p>
      </div>
      {billing === "soon" && (
        <p role="status" className="mx-auto mt-8 max-w-xl rounded-2xl bg-accent-soft px-5 py-3 text-center text-sm">
          Paid plans are coming soon. You can use the Free plan in the meantime.
        </p>
      )}
      {billing === "canceled" && (
        <p role="status" className="mx-auto mt-8 max-w-xl rounded-2xl bg-accent-soft px-5 py-3 text-center text-sm">
          Checkout canceled. You haven&apos;t been charged.
        </p>
      )}
      {!paymentsOn && (
        <p className="mx-auto mt-8 max-w-xl text-center text-sm text-muted" data-testid="payments-soon">
          Paid plans open soon. Everyone can use the Free plan today.
        </p>
      )}
      <div className="mt-10">
        <PlanCards current={current} signedIn={Boolean(ctx)} paymentsOn={paymentsOn} />
      </div>
      {founderUrl && <FounderPass href={founderUrl} />}
      <div className="mx-auto mt-14 max-w-3xl space-y-6 text-sm text-muted">
        <div>
          <h2 className="text-base font-medium text-ink">What counts as a reply?</h2>
          <p className="mt-1">Each answer from a character counts as one reply. Daily allowances reset at midnight UTC. You can also set a lower personal limit in Settings.</p>
        </div>
        <div>
          <h2 className="text-base font-medium text-ink">Is it really AI?</h2>
          <p className="mt-1">Yes. Every SamIAm character is an AI and is labeled that way everywhere. Characters can be wrong, and they are not a substitute for professional advice.</p>
        </div>
        <div>
          <h2 className="text-base font-medium text-ink">How do I cancel?</h2>
          <p className="mt-1">Open Settings, then Manage billing. You keep your plan until the end of the period you paid for. Payments are processed by Stripe; we never see your full card number.</p>
        </div>
        <div>
          <h2 className="text-base font-medium text-ink">Who can use SamIAm?</h2>
          <p className="mt-1">Adults 18 and over. Prices are in US dollars; sales tax may apply where required.</p>
        </div>
      </div>
    </SiteShell>
  );
}
