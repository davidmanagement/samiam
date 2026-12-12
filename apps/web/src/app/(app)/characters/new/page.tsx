import type { Metadata } from "next";
import Link from "next/link";
import { requireContext } from "@/lib/server/session";

export const metadata: Metadata = { title: "Create a character" };

const steps = ["Identity and tagline", "Personality and background", "Appearance", "Voice", "Memory and boundaries"];

export default async function NewCharacterPage() {
  await requireContext();
  return (
    <div className="max-w-2xl">
      <Link href="/dashboard" className="text-sm text-muted hover:text-ink">
        ← Back to characters
      </Link>
      <h1 className="mt-4 font-display text-4xl">Create a character</h1>
      <p className="mt-3 text-muted">
        The character creator is being built now (Phase 2). Here is what it will walk you through:
      </p>
      <ol className="mt-8 space-y-3">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center gap-4 rounded-2xl border border-line bg-white px-5 py-4">
            <span className="font-display text-accent">{String(i + 1).padStart(2, "0")}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-sm text-muted">Every character you make will be labeled as AI.</p>
    </div>
  );
}
