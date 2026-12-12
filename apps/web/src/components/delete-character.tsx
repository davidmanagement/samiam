"use client";

import { useState } from "react";
import { deleteCharacterAction } from "@/app/actions/characters";

export function DeleteCharacterButton({ id, name, className = "" }: { id: string; name: string; className?: string }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        aria-label={"Delete " + name}
        onClick={() => setConfirming(true)}
        className={"rounded-full border border-line px-4 py-2 text-sm text-[#8a1c12] transition hover:border-[#8a1c12] hover:bg-[#fdecea] " + className}
      >
        Delete
      </button>
    );
  }
  return (
    <form action={deleteCharacterAction} className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#fdecea] px-3 py-2 text-sm">
      <input type="hidden" name="id" value={id} />
      <span className="text-[#8a1c12]">Delete {name} for good?</span>
      <button type="submit" className="rounded-full bg-[#8a1c12] px-3 py-1.5 font-medium text-white">
        Yes, delete
      </button>
      <button type="button" onClick={() => setConfirming(false)} className="rounded-full px-3 py-1.5 text-ink hover:bg-white">
        Keep
      </button>
    </form>
  );
}
