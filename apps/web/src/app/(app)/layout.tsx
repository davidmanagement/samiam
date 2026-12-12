import { Wordmark } from "@samiam/ui";
import Link from "next/link";
import { signOutAction } from "@/app/actions/auth";
import { getBackend } from "@/lib/server/backend";
import { requireContext } from "@/lib/server/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireContext();
  const mode = getBackend().mode;
  return (
    <div className="min-h-screen">
      {mode === "local" && (
        <div className="bg-ink px-4 py-2 text-center text-xs text-paper/80">
          Local development mode: accounts are stored on this machine only.
        </div>
      )}
      <header className="border-b border-line bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <Link href="/dashboard" aria-label="Dashboard">
            <Wordmark />
          </Link>
          <nav className="flex items-center gap-1 whitespace-nowrap text-sm sm:gap-2">
            <Link href="/dashboard" className="rounded-full px-3 py-2 hover:bg-white">
              Characters
            </Link>
            <Link href="/settings" className="rounded-full px-3 py-2 hover:bg-white">
              Settings
            </Link>
            <form action={signOutAction}>
              <button type="submit" className="rounded-full px-3 py-2 text-muted hover:bg-white hover:text-ink">
                Sign out
              </button>
            </form>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
      <footer className="mx-auto max-w-6xl px-6 pb-10 text-xs text-muted">
        Signed in as {user.email}. SamIAm characters are AI, not real people.
      </footer>
    </div>
  );
}
