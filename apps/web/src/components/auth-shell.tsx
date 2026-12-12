import { AiBadge, Wordmark } from "@samiam/ui";
import Link from "next/link";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-paper lg:flex lg:flex-col lg:justify-between">
        <Link href="/">
          <Wordmark className="text-paper" />
        </Link>
        <div>
          <AiBadge className="bg-paper/10" />
          <p className="mt-6 max-w-md font-display text-4xl leading-tight">
            Characters with depth. Labels with honesty.
          </p>
          <p className="mt-4 max-w-md text-paper/60">
            Everything you create on SamIAm is clearly AI, private by default, and yours to delete.
          </p>
        </div>
        <div aria-hidden className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-accent/40 blur-3xl" />
      </aside>
      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <Link href="/" className="lg:hidden">
            <Wordmark />
          </Link>
          <h1 className="mt-8 font-display text-4xl lg:mt-0">{title}</h1>
          <p className="mt-2 text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
