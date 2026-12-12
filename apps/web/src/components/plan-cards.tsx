import { PLANS, PLAN_IDS, formatPrice, type PlanId } from "@samiam/payments";
import Link from "next/link";

/**
 * The three plan cards, used on /pricing and in Settings. Paid buttons post to /api/billing/checkout.
 * When payments aren't configured they show a disabled "Coming soon" instead.
 */
export function PlanCards({ current, signedIn, paymentsOn }: { current: PlanId | null; signedIn: boolean; paymentsOn: boolean }) {
  return (
    <div className="grid gap-5 md:grid-cols-3" data-testid="plan-cards">
      {PLAN_IDS.map((id) => {
        const plan = PLANS[id];
        const isCurrent = current === id;
        return (
          <section
            key={id}
            data-testid={"plan-" + id}
            className={"flex flex-col rounded-3xl border bg-white p-6 " + (plan.highlight ? "border-accent shadow-[0_20px_60px_-30px_rgba(91,61,245,0.6)]" : "border-line")}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-medium">{plan.name}</h2>
              {plan.highlight && <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs text-accent">Most popular</span>}
            </div>
            <p className="mt-4">
              <span className="font-display text-4xl">{formatPrice(plan.monthlyPriceCents)}</span>
              <span className="text-muted">{plan.monthlyPriceCents ? " / month" : " forever"}</span>
            </p>
            <p className="mt-2 text-sm text-muted">{plan.tagline}</p>
            <ul className="mt-5 flex-1 space-y-2 text-sm">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <span aria-hidden className="text-accent">✓</span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6">
              {isCurrent ? (
                <p className="rounded-full border border-line px-5 py-2.5 text-center text-sm text-muted">Your current plan</p>
              ) : id === "free" ? (
                signedIn ? null : (
                  <Link href="/signup" className="block rounded-full border border-ink px-5 py-2.5 text-center text-sm font-medium hover:bg-ink hover:text-paper">
                    Start free
                  </Link>
                )
              ) : paymentsOn ? (
                <form method="post" action="/api/billing/checkout">
                  <input type="hidden" name="plan" value={id} />
                  <button type="submit" className="w-full rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper hover:bg-accent">
                    {signedIn ? (current && current !== "free" ? "Switch to " : "Upgrade to ") + plan.name : "Choose " + plan.name}
                  </button>
                </form>
              ) : (
                <button type="button" disabled className="w-full cursor-not-allowed rounded-full border border-line px-5 py-2.5 text-sm text-muted" aria-label={plan.name + ": coming soon"}>
                  Coming soon
                </button>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
