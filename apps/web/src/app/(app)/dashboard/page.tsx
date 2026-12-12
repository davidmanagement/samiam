import { AiBadge } from "@samiam/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { CharacterAvatar } from "@/components/character-avatar";
import { DeleteCharacterButton } from "@/components/delete-character";
import { getBackend } from "@/lib/server/backend";
import { planFor } from "@/lib/server/plan";
import { requireContext } from "@/lib/server/session";

export const metadata: Metadata = { title: "Your characters" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  const ctx = await requireContext();
  const characters = await getBackend().data.listCharacters(ctx);
  const plan = await planFor(ctx);
  return (
    <div>
      {deleted && (
        <p role="status" data-testid="deleted-notice" className="mb-6 rounded-2xl bg-accent-soft px-5 py-3 text-sm">
          Character deleted.
        </p>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted">
            Welcome, {ctx.user.displayName} ·{" "}
            <Link href="/settings#plan" className="underline-offset-4 hover:underline" data-testid="plan-chip">
              {plan.name} plan{plan.id === "pro" ? "" : " · see plans"}
            </Link>
          </p>
          <h1 className="mt-1 font-display text-4xl">Your characters</h1>
        </div>
        <Link
          href="/characters/new"
          className="inline-flex items-center justify-center rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper hover:bg-accent"
        >
          + Create character
        </Link>
      </div>

      {characters.length === 0 ? (
        <div className="mt-10 rounded-[2rem] border border-dashed border-line bg-white/60 px-6 py-16 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-accent to-ember font-display text-2xl text-white">
            ?
          </div>
          <h2 className="mt-6 font-display text-2xl">No characters yet</h2>
          <p className="mx-auto mt-2 max-w-md text-muted">
            Your first character could be a mentor, a story companion or a practice partner. You decide who they are.
          </p>
          <Link
            href="/characters/new"
            className="mt-6 inline-flex rounded-full border border-ink px-5 py-2.5 text-sm font-medium hover:bg-ink hover:text-paper"
          >
            Create your first character
          </Link>
        </div>
      ) : (
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="character-list">
          {characters.map((c) => (
            <li key={c.id} className="flex flex-col rounded-3xl border border-line bg-white p-5" data-testid="character-card">
              <Link href={"/characters/" + c.id} className="flex items-center gap-4" aria-label={"View " + c.name}>
                <CharacterAvatar name={c.name} appearance={c.appearance} size={64} decorative className="h-16 w-16" />
                <span className="min-w-0">
                  <span className="block truncate font-display text-xl">{c.name}</span>
                  <AiBadge className="mt-1" />
                </span>
              </Link>
              <p className="mt-3 line-clamp-2 min-h-10 text-sm text-muted">{c.tagline ?? "No tagline yet"}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Link href={"/characters/" + c.id} className="rounded-full border border-line px-4 py-2 text-sm hover:border-ink">
                  View
                </Link>
                <Link href={"/characters/" + c.id + "/edit"} aria-label={"Edit " + c.name} className="rounded-full border border-line px-4 py-2 text-sm hover:border-ink">
                  Edit
                </Link>
                <DeleteCharacterButton id={c.id} name={c.name} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
