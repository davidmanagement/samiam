import type { Metadata } from "next";
import Link from "next/link";
import { DeckRequestForm } from "@/components/deck-request-form";
import { SiteShell } from "@/components/site-shell";
import { getCurrentContext } from "@/lib/server/session";
import { SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Investors",
  description: "An honest overview of SamIAm for prospective investors: the product, our values, the business model and labeled projections. Not an offer of securities.",
  alternates: { canonical: "/investors" },
};

const UPDATED = "December 12, 2026";

const SCENARIOS = [
  {
    name: "Base (subscriptions only)",
    what: "Freemium consumer subscriptions plus small add-ons.",
    mrr: "$1.3K",
    arr: "$289K",
    be: "2029",
    odds: "1–3%",
  },
  {
    name: "Creator-led (our planned model)",
    what: "Base case plus the planned creator marketplace and business-licensing pilots. Planned, not built.",
    mrr: "$5.7K",
    arr: "$1.71M",
    be: "2028",
    odds: "2–5%",
  },
];

export default async function InvestorsPage() {
  const ctx = await getCurrentContext();
  return (
    <SiteShell signedIn={Boolean(ctx)}>
      <div className="max-w-3xl space-y-10 leading-relaxed">
        <header>
          <p className="text-sm font-medium uppercase tracking-wide text-accent">Investors</p>
          <h1 className="mt-2 font-display text-5xl tracking-tight">SamIAm: an honest overview</h1>
          <p className="mt-3 text-sm text-muted">Last updated {UPDATED} · Prepared with AI assistance</p>
        </header>

        <section aria-labelledby="not-an-offer" data-testid="no-offer" className="rounded-3xl border-2 border-ink bg-white p-6">
          <h2 id="not-an-offer" className="text-lg font-medium">Not an offer to sell securities</h2>
          <p className="mt-2">
            This page is for general information only. It is <strong>not an offer to sell, or a solicitation of an offer to buy, any securities</strong> in SamIAm or any
            related company, and it is not a prospectus. Nothing on this page sets out or implies investment terms.
          </p>
        </section>

        <section aria-labelledby="forward-looking" data-testid="forward-looking" className="rounded-3xl border border-line bg-white p-6">
          <h2 id="forward-looking" className="text-lg font-medium">Forward-looking statements</h2>
          <p className="mt-2">
            This page contains forward-looking statements, including projections of revenue, break-even timing and the odds of reaching milestones. They rest on
            assumptions that may prove wrong and on risks that may not be known, and <strong>actual results may differ materially</strong>. Every projection on this page
            is a projection, not a result. Stretch targets are goals, not forecasts. The odds shown are judgment calls by the founder team, anchored to published base
            rates; they are not statistical predictions and are not based on SamIAm data, because there is none yet. Third-party figures come from the sources cited in
            our investor deck; some are company-reported or vendor estimates and have not been independently verified. Nothing here is legal, tax or investment advice.
          </p>
        </section>

        <section aria-labelledby="status">
          <h2 id="status" className="font-display text-2xl">Where we are today</h2>
          <p className="mt-3">
            SamIAm is <strong>pre-revenue and in beta</strong>. The product is built and deployed, but it has no paying customers and <strong>$0 revenue</strong> as of{" "}
            {UPDATED}. Paid plans are built but not switched on, and the creator marketplace described below is a plan, not a product.
          </p>
        </section>

        <section aria-labelledby="product">
          <h2 id="product" className="font-display text-2xl">The product</h2>
          <p className="mt-3">
            SamIAm is a web app where adults design an AI character and talk with it by text and voice. It includes a step-by-step character wizard, streaming chat with
            memory the user can view and delete, optional voice read-aloud, and free, Plus and Pro plans. Every character is labeled as AI and says so when asked.
          </p>
        </section>

        <section aria-labelledby="values">
          <h2 id="values" className="font-display text-2xl">Our values: The Humility Code</h2>
          <p className="mt-3">
            SamIAm is built under{" "}
            <a className="underline underline-offset-4" href="https://davidmanagement.github.io/humility-code/">The Humility Code</a>: admit limits, restrain power, refuse
            deception, protect people from harm, and make love known. In the product that means:
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-6">
            <li>Always labeled AI, with reminders while a chat stays open, and crisis messages pointed to real help (see <a className="underline underline-offset-4" href="/safety">Safety</a>).</li>
            <li>For adults (18+) only, and no adult content.</li>
            <li>No ads inside chats, and no paywalled affection or attention.</li>
            <li>No real person&apos;s face or voice without that person&apos;s authorization.</li>
          </ul>
        </section>

        <section aria-labelledby="model">
          <h2 id="model" className="font-display text-2xl">Business model</h2>
          <ul className="mt-3 list-disc space-y-2 pl-6">
            <li><strong>Subscriptions (built):</strong> a free plan plus paid Plus and Pro plans, with optional add-ons such as extra voice minutes, premium characters and memory packs. Affection is never sold.</li>
            <li>
              <strong>Creator marketplace (planned, not built):</strong> creators could offer authorized AI companions of themselves to their fans. SamIAm would keep 30%
              and the creator would receive 70%. Only a creator&apos;s own likeness and voice, with that creator&apos;s verified authorization, would be allowed, and the AI would be
              labeled as AI in every chat. Creators can join the waitlist on our <Link href="/creators">Creators page</Link>. Fans could never make a creator&apos;s voice say words the fan writes.
            </li>
            <li><strong>Business licensing (upside, not built):</strong> a white-label companion for senior-living and wellbeing programs, priced per seat.</li>
          </ul>
        </section>

        <section aria-labelledby="scenarios">
          <h2 id="scenarios" className="font-display text-2xl">Scenario projections</h2>
          <p className="mt-3">
            The table shows <strong>projections</strong> from our financial model, not results. MRR is monthly recurring revenue; ARR is annual recurring revenue (MRR × 12).
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-sm" data-testid="scenario-table">
              <thead>
                <tr className="border-b border-line text-left">
                  <th className="py-2 pr-4 font-medium">Scenario (projection)</th>
                  <th className="py-2 pr-4 font-medium">Projected MRR, Dec 2027</th>
                  <th className="py-2 pr-4 font-medium">Projected ARR, Dec 2030</th>
                  <th className="py-2 pr-4 font-medium">Projected break-even year</th>
                  <th className="py-2 font-medium">Estimated odds of $1M ARR by 2030</th>
                </tr>
              </thead>
              <tbody>
                {SCENARIOS.map((s) => (
                  <tr key={s.name} className="border-b border-line align-top">
                    <td className="py-3 pr-4"><span className="font-medium">{s.name}</span><br /><span className="text-muted">{s.what}</span></td>
                    <td className="py-3 pr-4">{s.mrr}</td>
                    <td className="py-3 pr-4">{s.arr}</td>
                    <td className="py-3 pr-4">{s.be}</td>
                    <td className="py-3">{s.odds}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-4 list-disc space-y-2 pl-6">
            <li>Creator-led is the plan we would carry out, <strong>not the most likely outcome</strong>. We estimate a 15–30% chance of hitting the creator-led projection itself, and it depends on recruiting 10–20 creators who promote it in the first year.</li>
            <li>Our founder&apos;s long-term <strong>$100M goal is a goal, not a forecast</strong>. We estimate its odds at well under 1%.</li>
            <li>Sources and assumptions: the model and deck cite Appfigures via TechCrunch (Aug 2025), RevenueCat State of Subscription Apps (2025, 2026), Sensor Tower (Apr 2026), and published creator-platform fees (OnlyFans, Patreon, Cameo, Fanvue), among others. Inputs without a published source are labeled as assumptions in the model.</li>
          </ul>
        </section>

        <section aria-labelledby="request" className="rounded-3xl border border-line bg-white p-6">
          <h2 id="request" className="font-display text-2xl">Request the deck</h2>
          <p className="mt-3 mb-5">If you would like our investor deck, send us a request. We review each request before sharing anything.</p>
          <DeckRequestForm email={SUPPORT_EMAIL} />
        </section>

        <p className="text-sm text-muted">Prepared with AI assistance.</p>
      </div>
    </SiteShell>
  );
}
