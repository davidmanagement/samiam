import type { Metadata } from "next";
import { SiteShell } from "@/components/site-shell";
import { getCurrentContext } from "@/lib/server/session";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = { title: "Contact", description: "How to reach the SamIAm team.", alternates: { canonical: "/contact" } };

export default async function ContactPage() {
  const ctx = await getCurrentContext();
  return (
    <SiteShell signedIn={Boolean(ctx)}>
      <div className="max-w-2xl">
        <h1 className="font-display text-5xl tracking-tight">Contact</h1>
        <p className="mt-4 text-lg text-muted">We&apos;re a small team and we read everything.</p>
        <div className="mt-10 space-y-6">
          <section className="rounded-3xl border border-line bg-white p-6">
            <h2 className="text-lg font-medium">Support, billing and privacy requests</h2>
            {CONTACT_EMAIL ? (
              <p className="mt-2">
                Email <a className="underline underline-offset-4" href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>. We aim to reply within two business days.
              </p>
            ) : (
              <p className="mt-2 text-muted" data-testid="contact-email-pending">
                Our support inbox is being set up. Until then, you can manage billing in Settings, delete memories, conversations and characters yourself, and
                send feedback through GitHub below.
              </p>
            )}
          </section>
          <section className="rounded-3xl border border-line bg-white p-6">
            <h2 className="text-lg font-medium">Feedback and bug reports</h2>
            <p className="mt-2">
              Open an issue on{" "}
              <a className="underline underline-offset-4" href="https://github.com/davidmanagement/samiam/issues">
                GitHub
              </a>
              . Issues are public, so please don&apos;t include personal details or conversation content.
            </p>
          </section>
          <section className="rounded-3xl border border-line bg-white p-6">
            <h2 className="text-lg font-medium">In a crisis?</h2>
            <p className="mt-2">SamIAm characters are AI and can&apos;t help in an emergency. Contact local emergency services, or in the US call or text 988.</p>
          </section>
        </div>
      </div>
    </SiteShell>
  );
}
