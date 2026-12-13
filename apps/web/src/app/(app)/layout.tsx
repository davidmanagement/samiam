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
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-4 sm:gap-4 sm:px-6">
          <Link href="/dashboard" aria-label="Dashboard">
            <Wordmark />
          </Link>
          <nav className="flex items-center gap-0 whitespace-nowrap text-sm sm:gap-2">
            <Link href="/dashboard" className="rounded-full px-2 py-2 hover:bg-white sm:px-3">
              Characters
            </Link>
            <Link href="/chat" className="rounded-full px-2 py-2 hover:bg-white sm:px-3">
              Chats
            </Link>
            <Link href="/settings" className="rounded-full px-2 py-2 hover:bg-white sm:px-3">
              Settings
            </Link>
            <form action={signOutAction}>
              <button type="submit" className="rounded-full px-2 py-2 text-muted hover:bg-white hover:text-ink sm:px-3">
                Sign out
              </button>
            </form>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <footer className="mx-auto flex max-w-6xl flex-col gap-2 px-6 pb-10 text-xs text-muted sm:flex-row sm:justify-between">
        <span>Signed in as {user.email}. SamIAm characters are AI, not real people.</span>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-4">
          <Link href="/pricing" className="hover:text-ink">Plans</Link>
          <Link href="/terms" className="hover:text-ink">Terms</Link>
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <Link href="/safety" className="hover:text-ink">Safety</Link>
          <Link href="/contact" className="hover:text-ink">Contact</Link>
        </nav>
      </footer>
    </div>
  );
}
