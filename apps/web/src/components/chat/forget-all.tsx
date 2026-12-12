"use client";

import { useState } from "react";
import { clearMemoriesAction } from "@/app/actions/chat";

export function ForgetAllButton({ characterId, name }: { characterId: string; name: string }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="rounded-full border border-line px-4 py-2 text-sm text-[#8a1c12] hover:border-[#8a1c12] hover:bg-[#fdecea]"
      >
        Forget everything
      </button>
    );
  }
  return (
    <form action={clearMemoriesAction} onSubmit={() => setConfirming(false)} className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#fdecea] px-3 py-2 text-sm">
      <input type="hidden" name="characterId" value={characterId} />
      <span className="text-[#8a1c12]">Erase everything {name} remembers about you?</span>
      <button type="submit" className="rounded-full bg-[#8a1c12] px-3 py-1.5 font-medium text-white">
        Yes, forget all
      </button>
      <button type="button" onClick={() => setConfirming(false)} className="rounded-full px-3 py-1.5 text-ink hover:bg-white">
        Keep
      </button>
    </form>
  );
}
