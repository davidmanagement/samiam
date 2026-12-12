import type { Metadata } from "next";
import { Prose, SiteShell } from "@/components/site-shell";
import { getCurrentContext } from "@/lib/server/session";
import { CONTACT_EMAIL, LEGAL_UPDATED, OPERATOR } from "@/lib/site";

export const metadata: Metadata = { title: "Terms of Service", description: "The terms for using SamIAm.", alternates: { canonical: "/terms" } };

export default async function TermsPage() {
  const ctx = await getCurrentContext();
  return (
    <SiteShell signedIn={Boolean(ctx)}>
      <Prose>
        <h1 className="font-display text-5xl tracking-tight">Terms of Service</h1>
        <p className="text-sm text-muted">Last updated {LEGAL_UPDATED}</p>
        <p>
          These terms explain how SamIAm works and what we ask of you. SamIAm is operated by {OPERATOR} (&quot;we&quot;, &quot;us&quot;). By creating an
          account or using SamIAm you agree to these terms and to our <a href="/privacy">Privacy Policy</a>.
        </p>

        <h2>1. Who can use SamIAm</h2>
        <p>You must be at least 18 years old. Accounts are personal; keep your password safe and tell us if you think someone else is using your account.</p>

        <h2>2. Every character is an AI</h2>
        <ul>
          <li>Characters on SamIAm are artificial intelligence, not real people. They are labeled as AI everywhere and will say so if asked.</li>
          <li>AI replies can be wrong, incomplete or inappropriate. Don&apos;t rely on them for medical, legal, financial, safety or other professional advice.</li>
          <li>SamIAm is not an emergency or crisis service. If you or someone else is in danger, contact local emergency services. In the US you can call or text 988.</li>
          <li>Voices you hear are AI-generated. Where a voice is based on a real person, it is used only with that person&apos;s permission.</li>
        </ul>

        <h2>3. What you may and may not create</h2>
        <p>You own the characters and text you create. You give us permission to store and process them to run SamIAm for you. You agree not to use SamIAm to:</p>
        <ul>
          <li>create a character based on a real person&apos;s name, likeness or voice without their documented consent;</li>
          <li>impersonate anyone, or present AI output as coming from a real person;</li>
          <li>create sexual content involving minors, or any content that sexualizes minors, under any circumstances;</li>
          <li>harass, threaten, defraud or deceive others, or promote violence, self-harm or illegal activity;</li>
          <li>break the law, infringe others&apos; rights, or try to get around safety features, usage limits or security.</li>
        </ul>
        <p>We may remove content or suspend accounts that break these rules, and we may report illegal content where the law requires.</p>

        <h2>4. Plans, billing and cancellation</h2>
        <ul>
          <li>The Free plan costs nothing. Paid plans (Plus and Pro) are monthly subscriptions billed in advance in US dollars, plus any tax required by law.</li>
          <li>Subscriptions renew automatically each month until you cancel. You can cancel anytime from Settings → Manage billing; you keep your plan until the end of the period you paid for.</li>
          <li>Except where the law requires otherwise, payments are not refundable for partial months. If something went wrong, contact us and we&apos;ll make it right where we reasonably can.</li>
          <li>Each plan includes daily and monthly allowances shown on the <a href="/pricing">Pricing</a> page. We may change prices or allowances with at least 30 days&apos; notice before your next renewal.</li>
          <li>Payments are processed by Stripe. We never receive your full card number.</li>
        </ul>

        <h2>5. Availability and changes</h2>
        <p>
          We work to keep SamIAm running well, but it is provided &quot;as is&quot; and may sometimes be unavailable. We may change or discontinue features.
          If we make material changes to these terms we&apos;ll tell you in the app or by email before they take effect.
        </p>

        <h2>6. Ending your account</h2>
        <p>You can stop using SamIAm at any time and ask us to delete your account. We may suspend or end accounts that break these terms or put others at risk.</p>

        <h2>7. Disclaimers and limits of liability</h2>
        <p>
          To the fullest extent the law allows, SamIAm is provided without warranties of any kind, and our total liability for any claim relating to SamIAm is
          limited to the amount you paid us in the 12 months before the claim (or $50 if you paid nothing). Nothing in these terms limits rights you have under
          consumer protection laws that can&apos;t be waived.
        </p>

        <h2>8. Contact</h2>
        <p>
          Questions about these terms? Reach us through {CONTACT_EMAIL ? (
            <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
          ) : (
            <a href="/contact">our Contact page</a>
          )}.
        </p>
      </Prose>
    </SiteShell>
  );
}
