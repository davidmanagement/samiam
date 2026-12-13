import { Wordmark } from "@samiam/ui";
import Link from "next/link";

export const FOOTER_LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/security", label: "Security" },
  { href: "/safety", label: "Safety" },
  { href: "/contact", label: "Contact" },
  { href: "/creators", label: "Creators" },
  { href: "/investors", label: "Investors" },
  { href: "https://davidmanagement.github.io/humility-code/", label: "The Humility Code" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 SamIAm. Characters on SamIAm are AI, not real people.</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-4 gap-y-1">
          {FOOTER_LINKS.map((l) => (
            <a key={l.href} href={l.href} className="hover:text-ink">
              {l.label}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}

/** Header and footer for public pages (pricing, legal, contact). */
export function SiteShell({ signedIn, children }: { signedIn: boolean; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <Link href="/" aria-label="SamIAm home">
          <Wordmark />
        </Link>
        <nav className="flex items-center gap-1 text-sm sm:gap-3">
          <Link href="/pricing" className="rounded-full px-3 py-2 text-muted hover:text-ink">
            Pricing
          </Link>
          {signedIn ? (
            <Link href="/dashboard" className="rounded-full bg-ink px-4 py-2 text-paper hover:bg-accent">
              Dashboard
            </Link>
          ) : (
            <>
              <Link href="/login" className="rounded-full px-3 py-2 text-muted hover:text-ink">
                Log in
              </Link>
              <Link href="/signup" className="rounded-full bg-ink px-4 py-2 text-paper hover:bg-accent">
                Sign up
              </Link>
            </>
          )}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pb-20 pt-6">{children}</main>
      <SiteFooter />
    </div>
  );
}

/** Readable long-form text (Terms, Privacy). */
export function Prose({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-3xl space-y-4 leading-relaxed text-ink/90 [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-2xl [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
      {children}
    </div>
  );
}
