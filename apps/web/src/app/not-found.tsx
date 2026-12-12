import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <h1 className="font-display text-5xl">Not found</h1>
      <p className="mt-3 text-muted">That page doesn&apos;t exist.</p>
      <Link href="/" className="mt-6 rounded-full bg-ink px-5 py-2.5 text-sm text-paper">
        Go home
      </Link>
    </main>
  );
}
