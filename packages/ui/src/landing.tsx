import type { ReactNode } from "react";
import { AiBadge } from "./ai-badge";
import { Wordmark } from "./wordmark";

export interface Cta {
  href: string;
  label: string;
}

export interface LandingProps {
  primaryCta: Cta;
  secondaryCta: Cta;
  headerLink?: Cta;
  statusNote?: string;
  /** Optional media (e.g. the founder welcome video) shown in the hero; the example character moves below. */
  heroMedia?: ReactNode;
  /** When set, the visitor is signed in: sign-up / log-in calls to action become this dashboard link. */
  signedInCta?: Cta;
  /** Extra header links shown before the log-in link (e.g. Pricing). */
  navLinks?: Cta[];
  /** Footer links (e.g. Pricing, Terms, Privacy, Contact). */
  footerLinks?: Cta[];
}

const steps = [
  { n: "01", title: "Design", body: "Shape a personality: look, background story, traits, knowledge and the way they talk." },
  { n: "02", title: "Give them a voice", body: "Pick a synthetic voice that fits. Real voices only with the speaker's documented consent." },
  { n: "03", title: "Talk", body: "Chat by text or voice. Your character remembers what matters, and you can make it forget." },
];

const principles = [
  { title: "Always labeled AI", body: "Every character carries an AI label and will say so plainly if you ask. No pretending to be human." },
  { title: "Consent for likeness", body: "No real person's face or voice without their documented consent. Fictional by default." },
  { title: "Private by default", body: "Your characters and conversations are yours. You can view and delete what a character remembers." },
  { title: "Adults first", body: "SamIAm is 18+ during early access while we build proper age protections." },
];

const audiences = [
  { title: "People", body: "Story characters, practice partners for interviews, languages and hard conversations, and tutors you design yourself.", tag: "First" },
  { title: "Creators", body: "Make an AI version of yourself, with your own documented consent for face and voice, and let your audience talk to it. Paid creator tools are planned.", tag: "Later" },
  { title: "Businesses", body: "Branded AI representatives for support, sales, training and demos, clearly labeled as AI.", tag: "Later" },
];

function Button({ cta, variant }: { cta: Cta; variant: "primary" | "ghost" }) {
  const base = "inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-medium transition";
  const style =
    variant === "primary"
      ? "bg-ink text-paper hover:bg-accent"
      : "border border-line bg-white/60 text-ink hover:border-ink";
  return (
    <a href={cta.href} className={base + " " + style}>
      {cta.label}
    </a>
  );
}

function CharacterPreview() {
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div aria-hidden className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-accent-soft via-paper to-[#fde3d8] blur-2xl" />
      <div className="rounded-[2rem] border border-line bg-white p-6 shadow-[0_30px_80px_-30px_rgba(22,20,26,0.35)]">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-accent to-ember font-display text-2xl text-white">
            M
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-display text-xl">Mara Quill</p>
              <AiBadge />
            </div>
            <p className="truncate text-sm text-muted">Retired lighthouse keeper · storyteller</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {["Patient", "Dry humor", "Sea lore"].map((t) => (
            <span key={t} className="rounded-full bg-paper px-3 py-1 text-xs text-muted">
              {t}
            </span>
          ))}
        </div>
        <div className="mt-6 space-y-3 text-sm">
          <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-paper">
            What did you love most about the lighthouse?
          </p>
          <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-md bg-paper px-4 py-2.5">
            The quiet just before a storm. The whole sea holds its breath. Shall I tell you about the winter of the long fog?
          </p>
        </div>
        <div className="mt-6 flex items-center gap-3 rounded-2xl border border-line px-4 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-xs text-white">▶</span>
          <div aria-hidden className="flex h-6 flex-1 items-center gap-[3px]">
            {[3, 6, 10, 7, 12, 5, 9, 14, 8, 4, 11, 6, 9, 3, 7, 12, 5, 8].map((h, i) => (
              <span key={i} className="w-1 rounded-full bg-ink/70" style={{ height: h * 1.6 }} />
            ))}
          </div>
          <span className="text-xs text-muted">Warm alto · synthetic</span>
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-muted">Example character. Fictional, and clearly AI.</p>
    </div>
  );
}

export function Landing({ primaryCta, secondaryCta, headerLink, statusNote, heroMedia, signedInCta, navLinks, footerLinks }: LandingProps) {
  const primary = signedInCta ?? primaryCta;
  return (
    <div className="min-h-screen bg-paper font-sans text-ink antialiased">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <a href="#top" aria-label="SamIAm home">
          <Wordmark />
        </a>
        <nav className="flex items-center gap-1 text-sm sm:gap-3">
          {navLinks?.map((l) => (
            <a key={l.href} href={l.href} className="inline-flex rounded-full px-3 py-2 text-muted hover:text-ink sm:px-4">
              {l.label}
            </a>
          ))}
          {signedInCta ? null : headerLink && (
            <a href={headerLink.href} className="inline-flex rounded-full px-3 py-2 text-muted hover:text-ink sm:px-4">
              {headerLink.label}
            </a>
          )}
          <a href={primary.href} className="rounded-full bg-ink px-4 py-2 text-paper hover:bg-accent">
            {primary.label}
          </a>
        </nav>
      </header>

      <main id="top">
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-6 pb-24 pt-8 md:grid-cols-[1.1fr_1fr] md:pt-16">
          <div className={heroMedia ? "order-2 md:order-1" : undefined}>
            <p className="mb-6 inline-flex rounded-full border border-line bg-white/70 px-3 py-1 text-xs uppercase tracking-[0.18em] text-muted">
              AI personalities, honestly made
            </p>
            <h1 className="font-display text-5xl leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
              Create someone <em className="text-accent">worth</em> talking to.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              Design an AI personality with its own look, voice, story and memory, then talk with it by text and voice.
              Every character is clearly labeled as AI, and no one&apos;s face or voice is used without consent.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button cta={primary} variant="primary" />
              <Button cta={secondaryCta} variant="ghost" />
            </div>
            {statusNote && <p className="mt-5 text-sm text-muted">{statusNote}</p>}
          </div>
          {heroMedia ? <div className="order-1 md:order-2">{heroMedia}</div> : <CharacterPreview />}
        </section>

        {heroMedia && (
          <section className="mx-auto max-w-6xl px-6 pb-24">
            <CharacterPreview />
          </section>
        )}

        <section className="border-y border-line bg-white/50">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <h2 className="font-display text-3xl sm:text-4xl">From idea to conversation in three steps.</h2>
            <div className="mt-12 grid gap-10 md:grid-cols-3">
              {steps.map((s) => (
                <div key={s.n}>
                  <p className="font-display text-sm text-accent">{s.n}</p>
                  <h3 className="mt-2 text-xl font-medium">{s.title}</h3>
                  <p className="mt-2 leading-relaxed text-muted">{s.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="principles" className="bg-ink text-paper">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="text-xs uppercase tracking-[0.2em] text-paper/60">Our principles</p>
            <h2 className="mt-3 max-w-2xl font-display text-3xl sm:text-5xl">Realistic characters. Zero deception.</h2>
            <div className="mt-14 grid gap-px overflow-hidden rounded-3xl bg-paper/15 sm:grid-cols-2">
              {principles.map((p) => (
                <div key={p.title} className="bg-ink p-8">
                  <h3 className="text-lg font-medium">{p.title}</h3>
                  <p className="mt-2 leading-relaxed text-paper/70">{p.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-24">
          <h2 className="font-display text-3xl sm:text-4xl">Built for people first.</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {audiences.map((a) => (
              <div key={a.title} className="rounded-3xl border border-line bg-white p-7">
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-medium">{a.title}</h3>
                  <span className="rounded-full bg-paper px-2.5 py-0.5 text-xs text-muted">{a.tag}</span>
                </div>
                <p className="mt-3 leading-relaxed text-muted">{a.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-24">
          <div className="rounded-[2rem] bg-gradient-to-br from-accent to-[#2a1d8f] px-8 py-16 text-center text-white sm:px-16">
            <h2 className="font-display text-3xl sm:text-5xl">Who will you create first?</h2>
            <div className="mt-8 flex justify-center">
              <a href={primary.href} className="rounded-full bg-white px-6 py-3 text-sm font-medium text-ink hover:bg-paper">
                {primary.label}
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 SamIAm. Characters on SamIAm are AI, not real people.</p>
          {footerLinks?.length ? (
            <nav aria-label="Footer" className="flex flex-wrap gap-x-4 gap-y-1">
              {footerLinks.map((l) => (
                <a key={l.href} href={l.href} className="hover:text-ink">
                  {l.label}
                </a>
              ))}
            </nav>
          ) : null}
          <p>Prepared with AI assistance.</p>
        </div>
      </footer>
    </div>
  );
}
