import { AiBadge } from "@samiam/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { getBackend } from "@/lib/server/backend";
import { requireContext } from "@/lib/server/session";

export const metadata: Metadata = { title: "Your characters" };

export default async function DashboardPage() {
  const ctx = await requireContext();
  const characters = await getBackend().data.listCharacters(ctx);
  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted">Welcome, {ctx.user.displayName}</p>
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
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {characters.map((c) => (
            <li key={c.id} className="rounded-3xl border border-line bg-white p-6">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-xl">{c.name}</p>
                <AiBadge />
              </div>
              {c.tagline && <p className="mt-2 text-sm text-muted">{c.tagline}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
