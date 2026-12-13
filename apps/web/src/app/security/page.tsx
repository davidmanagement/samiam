import type { Metadata } from "next";
import Link from "next/link";
import { Prose, SiteShell } from "@/components/site-shell";
import { getCurrentContext } from "@/lib/server/session";
import { CONTACT_EMAIL, LEGAL_UPDATED } from "@/lib/site";

export const metadata: Metadata = {
  title: "Security",
  description: "How SamIAm protects your account and your conversations, and what we can't promise.",
  alternates: { canonical: "/security" },
};

export default async function SecurityPage() {
  const ctx = await getCurrentContext();
  return (
    <SiteShell signedIn={Boolean(ctx)}>
      <Prose>
        <h1 className="font-display text-5xl tracking-tight">Security</h1>
        <p className="text-sm text-muted">Last updated {LEGAL_UPDATED}</p>
        <p>
          Your conversations can be personal, so we design SamIAm to protect them the way a careful financial service would: strong sign-in, tight
          limits on who can see what, and as little data kept as we can. Here is what is in place today, and, just as important, what is not.
        </p>

        <h2>Protecting your account</h2>
        <ul>
          <li><strong>Strong passwords.</strong> At least 12 characters, with a strength meter. We also check new passwords against the Have I Been Pwned list of leaked passwords using a method (k-anonymity) that never sends your password or its full hash to anyone, and we refuse ones that have appeared in breaches.</li>
          <li><strong>Passwords are never stored as text.</strong> Our sign-in provider (Supabase Auth) keeps only a salted bcrypt hash.</li>
          <li><strong>Optional two-step login.</strong> Turn on an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password and similar) in Settings. Once it&apos;s on, a stolen password alone is not enough to get in.</li>
          <li><strong>Brute-force protection.</strong> Repeated wrong passwords, sign-ups, reset requests and code guesses are rate limited. Error messages are the same whether or not an account exists, so nobody can use SamIAm to find out who has one.</li>
          <li><strong>Sessions that end.</strong> Login cookies are httpOnly (page scripts can&apos;t read them), Secure, and SameSite. You are signed out after 12 hours of inactivity and after 14 days regardless. You can sign out of every device at any time, and changing your password signs out all your other devices.</li>
          <li><strong>Re-checks for sensitive actions.</strong> Changing your password, turning off two-step login and deleting your account all ask for your current password again.</li>
          <li><strong>Password reset by email link</strong> that expires quickly, and that still needs your authenticator code if two-step login is on.</li>
        </ul>

        <h2>Protecting your data</h2>
        <ul>
          <li><strong>Encrypted in transit.</strong> The whole site is HTTPS-only (HSTS), and we send strict browser security headers: a Content-Security-Policy that blocks injected scripts, no framing by other sites (clickjacking protection), and tight referrer and permissions policies.</li>
          <li><strong>Encrypted at rest.</strong> Our database and hosting providers encrypt stored data on their side.</li>
          <li><strong>Your rows are yours.</strong> Every table that holds your characters, conversations and memories uses database row-level security, so even a bug in our app can&apos;t return another person&apos;s rows. We test this automatically.</li>
          <li><strong>Minimal logging.</strong> We don&apos;t write your messages, passwords or tokens to our logs. Rate-limit counters use one-way hashes, not raw email addresses or IPs.</li>
          <li><strong>Your data, your control.</strong> Download everything we store about you as a file, or permanently delete your account and its data yourself, any time, in Settings.</li>
          <li><strong>Founder voice protection.</strong> The founder&apos;s cloned voice can&apos;t be made to say words you type. See our <Link href="/privacy">Privacy Policy</Link> for how AI providers handle data.</li>
          <li><strong>No card numbers.</strong> Payments are handled by Stripe. We never see or store your card.</li>
        </ul>

        <h2>What we don&apos;t have, honestly</h2>
        <p>SamIAm is a young product run by a very small team. We are not a bank, and we don&apos;t claim bank-level certification.</p>
        <ul>
          <li>No independent security audit or penetration test yet, and no SOC 2 or ISO 27001 report. We use providers that hold such reports (Vercel, Supabase, Stripe), but that is theirs, not ours.</li>
          <li>Two-step login is optional today and uses authenticator-app codes. We don&apos;t support hardware security keys or passkeys yet.</li>
          <li>No automatic backup codes. Save the setup key when you turn on two-step login; if you lose both your device and the key, we have to verify your identity by hand to reset it.</li>
          <li>No 24/7 security team or fraud monitoring. We respond to reports as quickly as a small team can.</li>
          <li>Your conversations are readable by our systems (the AI needs them to reply). They are not end-to-end encrypted.</li>
        </ul>

        <h2>Tips for staying safe</h2>
        <ul>
          <li>Use a unique password from a password manager, and turn on two-step login.</li>
          <li>SamIAm will never ask for your password, setup key or codes by email, chat or social media.</li>
        </ul>

        <h2>Report a problem</h2>
        <p>
          Found a vulnerability or something that looks wrong? Please tell us privately first so we can fix it:{" "}
          {CONTACT_EMAIL ? <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a> : <Link href="/contact">use our Contact page</Link>}. Please don&apos;t access other
          people&apos;s data or disrupt the service while testing. Our <a href="/.well-known/security.txt">security.txt</a> has the same details.
        </p>
      </Prose>
    </SiteShell>
  );
}
