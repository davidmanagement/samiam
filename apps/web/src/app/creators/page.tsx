import type { Metadata } from "next";
import Link from "next/link";
import { BrandInterestForm, CreatorApplicationForm } from "@/components/creator-forms";
import { SiteShell } from "@/components/site-shell";
import { getCurrentContext } from "@/lib/server/session";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Creators",
  description: "Join the waitlist for SamIAm's planned, consent-first creator program: creators control their AI, AI is always labeled, no adult content, 18+.",
  alternates: { canonical: "/creators" },
};

export default async function CreatorsPage() {
  const ctx = await getCurrentContext();
  return (
    <SiteShell signedIn={Boolean(ctx)}>
      <div className="max-w-3xl space-y-10 leading-relaxed">
        <header>
          <p className="text-sm font-medium uppercase tracking-wide text-accent">Creators · Planned, not live</p>
          <h1 className="mt-2 font-display text-5xl tracking-tight">A consent-first creator program</h1>
          <p className="mt-3 text-sm text-muted">Prepared with AI assistance</p>
          <p className="mt-4 text-lg">
            SamIAm plans to let creators offer fans an AI version of themselves, built under{" "}
            <a className="underline underline-offset-4" href="https://davidmanagement.github.io/humility-code/">The Humility Code</a>. The program is{" "}
            <strong>planned, not live</strong>. This page is a waitlist and application only. We don&apos;t collect likeness, voice, photos or payment details here.
          </p>
        </header>

        <section aria-labelledby="rules" className="rounded-3xl border border-line bg-white p-6">
          <h2 id="rules" className="font-display text-2xl">The rules we plan to build on</h2>
          <ul className="mt-3 list-disc space-y-2 pl-6">
            <li><strong>You control your AI.</strong> A creator sets the boundaries, can review how their AI is used, and can pause or end it at any time.</li>
            <li><strong>No scripted words.</strong> Users can never make a creator&apos;s AI say words the user writes.</li>
            <li><strong>Always labeled AI.</strong> Every chat says clearly that it is an AI, not the creator in person.</li>
            <li><strong>Your likeness and voice, with your authorization.</strong> Only a creator&apos;s own likeness and voice, with that creator&apos;s verified consent, would be allowed.</li>
            <li><strong>No adult content,</strong> and no ads inside chats.</li>
            <li><strong>Adults only.</strong> Creators and users must be 18 or older.</li>
          </ul>
        </section>

        <section aria-labelledby="terms">
          <h2 id="terms" className="font-display text-2xl">Planned revenue split</h2>
          <p className="mt-3">
            <strong>Planned terms, subject to the final creator agreement:</strong> founding (early) creators would receive <strong>80%</strong> of fan payments, and creators who join later would receive{" "}
            <strong>70%</strong>. Nothing on this page is an offer or a contract.
          </p>
        </section>

        <section aria-labelledby="faq">
          <h2 id="faq" className="font-display text-2xl">Questions</h2>
          <dl className="mt-3 space-y-4">
            <div><dt className="font-medium">What can fans do?</dt><dd>Talk with a clearly labeled AI companion of a creator, within the boundaries the creator sets.</dd></div>
            <div><dt className="font-medium">Can I change my mind?</dt><dd>Yes. Creators would be able to pause or end their AI, and withdraw consent, at any time.</dd></div>
            <div><dt className="font-medium">When does it launch?</dt><dd>We don&apos;t have a launch date. Joining the waitlist doesn&apos;t commit you to anything.</dd></div>
            <div>
              <dt className="font-medium">What about brand deals?</dt>
              <dd>Brand licensing is also planned, not live. Any brand use would need the creator&apos;s approval for each campaign and clear AI disclosure. <strong>No political content</strong> would be allowed in brand deals.</dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="apply" className="rounded-3xl border border-line bg-white p-6">
          <h2 id="apply" className="font-display text-2xl">Apply to the creator waitlist</h2>
          <p className="mt-2 mb-5 text-muted">For creators aged 18 and over. An application is not a license; nothing is created from it.</p>
          <CreatorApplicationForm />
        </section>

        <section id="brands" aria-labelledby="brands-title" className="rounded-3xl border border-line bg-white p-6">
          <h2 id="brands-title" className="font-display text-2xl">Brand interest</h2>
          <p className="mt-2 mb-5 text-muted">For companies interested in future brand licensing with creators. Planned, not live. No political content.</p>
          <BrandInterestForm />
        </section>

        <p className="text-sm text-muted">
          Want your application or brand interest deleted? Email{" "}
          {CONTACT_EMAIL ? <a className="underline underline-offset-4" href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a> : <Link href="/contact">us</Link>} and we&apos;ll remove it.{" "}
          <Link href="/investors" className="underline underline-offset-4">Investors</Link>
        </p>
        <p className="text-sm text-muted">Prepared with AI assistance.</p>
      </div>
    </SiteShell>
  );
}
