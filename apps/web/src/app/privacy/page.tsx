import type { Metadata } from "next";
import { Prose, SiteShell } from "@/components/site-shell";
import { getCurrentContext } from "@/lib/server/session";
import { CONTACT_EMAIL, LEGAL_UPDATED, OPERATOR } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy Policy", description: "What SamIAm collects, why, and the choices you have.", alternates: { canonical: "/privacy" } };

export default async function PrivacyPage() {
  const ctx = await getCurrentContext();
  return (
    <SiteShell signedIn={Boolean(ctx)}>
      <Prose>
        <h1 className="font-display text-5xl tracking-tight">Privacy Policy</h1>
        <p className="text-sm text-muted">Last updated {LEGAL_UPDATED}</p>
        <p>
          This policy explains what SamIAm, operated by {OPERATOR}, collects and why. Short version: we collect what we need to run your characters and
          conversations, we don&apos;t sell your data, we don&apos;t show ads, and you can delete what characters remember about you.
        </p>

        <h2>What we collect</h2>
        <ul>
          <li><strong>Account:</strong> your email address, display name, and your confirmation that you are 18 or older. Passwords are stored only as secure hashes by our authentication provider.</li>
          <li><strong>What you create:</strong> your characters, conversations, and the memories characters keep about you.</li>
          <li><strong>Usage:</strong> counts of replies and voice characters, estimated AI costs, and timestamps, so we can apply plan limits and keep costs in check.</li>
          <li><strong>Creator waitlist and brand interest:</strong> if you apply on our <a href="/creators">Creators page</a>, we store what you enter: your name, email, main platform and handle, approximate audience size, content category, why you want to join, and your confirmations that you are 18 or older, that you own or are authorized to license your likeness and voice, and that we may contact you. For brand interest we store the company, contact name, email and use case. We use this only to review applications and contact you about the planned creator program, and only our admins can read it. We don&apos;t collect likeness, voice, photos or payment details through these forms. To have your submission deleted, email us (see Contact below).</li>
          <li><strong>Billing:</strong> if you subscribe, Stripe processes your payment. We store your plan, subscription status and Stripe customer ID, never your full card number.</li>
          <li><strong>Technical:</strong> essential cookies that keep you signed in, standard server logs (such as IP address and browser type) kept by our hosting providers for security, and one-way hashed counters that limit repeated sign-in attempts. We don&apos;t write your messages, passwords or sign-in tokens to our own logs. See our <a href="/security">Security page</a>.</li>
        </ul>

        <h2>How AI processing works</h2>
        <ul>
          <li>To write a character&apos;s reply, we send the character&apos;s description, relevant memories and recent messages to an AI model provider (currently OpenAI or Google Gemini, using their paid business APIs). Under those providers&apos; API terms, this data isn&apos;t used to train their models.</li>
          <li>When you use read-aloud, the reply text is sent to ElevenLabs to generate AI speech.</li>
          <li>If your browser offers voice typing, speech recognition is handled by your browser or its maker (for example, Google for Chrome), not by SamIAm.</li>
          <li>We don&apos;t use your conversations to train our own models.</li>
        </ul>

        <h2>How we use information</h2>
        <p>To provide and secure SamIAm, apply plan limits, process payments, respond to you, keep the service safe (including detecting misuse), and meet legal obligations. We don&apos;t sell or rent your personal information, and we don&apos;t use it for advertising.</p>

        <h2>Who we share it with</h2>
        <p>Only service providers that run SamIAm for us, under their own security and privacy commitments: Vercel (hosting), Supabase (database and sign-in), OpenAI or Google (AI replies), ElevenLabs (AI voice), and Stripe (payments). We may also disclose information if the law requires it or to protect people from harm.</p>

        <h2>Your choices and rights</h2>
        <ul>
          <li>View and delete any memory a character keeps about you from that character&apos;s Memories page, or clear them all.</li>
          <li>Delete conversations and characters at any time.</li>
          <li>Download a copy of all your data, or permanently delete your account, yourself under Settings, Security.</li>
          <li>Ask us for a copy of your data, to correct it, or to delete your account, through {CONTACT_EMAIL ? (
            <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
          ) : (
            <a href="/contact">our Contact page</a>
          )}. Depending on where you live (for example California or the EU/UK) you may have additional rights; we honor them.</li>
        </ul>

        <h2>Retention</h2>
        <p>We keep your content while your account is active. When you delete something it is removed from our database; backups held by our providers expire on their normal schedule. Billing records are kept as long as tax and accounting laws require.</p>

        <h2>Children</h2>
        <p>SamIAm is for adults 18 and over. We don&apos;t knowingly collect information from anyone under 18; if we learn we have, we delete it.</p>

        <h2>Security</h2>
        <p>Data is encrypted in transit, access is limited by row-level security so each user can only reach their own records, and API keys stay on our servers. No system is perfectly secure, so please use a strong, unique password.</p>

        <h2>Changes</h2>
        <p>If we make material changes, we&apos;ll update the date above and tell you in the app or by email.</p>

        <h2>Contact</h2>
        <p>
          Privacy questions or requests: {CONTACT_EMAIL ? (
            <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
          ) : (
            <a href="/contact">our Contact page</a>
          )}.
        </p>
      </Prose>
    </SiteShell>
  );
}
