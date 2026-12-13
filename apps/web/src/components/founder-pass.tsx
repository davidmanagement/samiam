import { FOUNDER_PASS } from "@/lib/founder";

/** Founding Member Pass card (D-042). Plain, specific and honest: what you pay, what you get, when, and how to get money back. */
export function FounderPass({ href }: { href: string }) {
  return (
    <section aria-labelledby="founder-heading" className="mx-auto mt-14 max-w-3xl rounded-3xl border border-line bg-white p-8" data-testid="founder-pass">
      <p className="text-xs uppercase tracking-[0.18em] text-muted">Founding members · limited to {FOUNDER_PASS.seats}</p>
      <h2 id="founder-heading" className="mt-2 font-display text-3xl">
        {FOUNDER_PASS.months} months of {FOUNDER_PASS.planName} for ${FOUNDER_PASS.priceUsd}, paid once
      </h2>
      <p className="mt-3 text-muted">
        Help us open the doors and get the {FOUNDER_PASS.planName} plan for {FOUNDER_PASS.months} months at about half the usual price. One payment, no automatic renewal: after {FOUNDER_PASS.months} months you simply go back to
        the Free plan unless you choose to subscribe.
      </p>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted">
        <li>Everything in the {FOUNDER_PASS.planName} plan, as described above, starting when you redeem the license key from your receipt in Settings.</li>
        <li>Full refund within {FOUNDER_PASS.refundDays} days, and a full refund for anyone if we haven&apos;t delivered your plan by the date on the checkout page.</li>
        <li>Only {FOUNDER_PASS.seats} passes will ever be sold. We won&apos;t invent a countdown or say &quot;only a few left&quot; unless it&apos;s true.</li>
        <li>SamIAm is an early product built by a very small team. Characters are AI and can be wrong.</li>
      </ul>
      <a href={href} rel="noopener" className="mt-6 inline-flex rounded-full bg-ink px-6 py-3 text-sm font-medium text-paper hover:bg-accent">
        Become a founding member
      </a>
    </section>
  );
}
