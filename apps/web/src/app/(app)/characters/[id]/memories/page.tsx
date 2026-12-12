import { AiBadge } from "@samiam/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteMemoryAction } from "@/app/actions/chat";
import { CharacterAvatar } from "@/components/character-avatar";
import { ForgetAllButton } from "@/components/chat/forget-all";
import { getBackend } from "@/lib/server/backend";
import { requireContext } from "@/lib/server/session";

export const metadata: Metadata = { title: "Memories" };
export const dynamic = "force-dynamic";

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KIND_LABEL: Record<string, string> = { fact: "Fact", preference: "Preference", event: "Event", summary: "Summary" };

export default async function MemoriesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireContext();
  if (!ID_RE.test(id)) notFound();
  const data = getBackend().data;
  const character = await data.getCharacter(ctx, id);
  if (!character) notFound();
  const memories = await data.listMemories(ctx, id);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={"/characters/" + id} className="text-sm text-muted hover:text-ink">
        ← {character.name}
      </Link>
      <div className="flex items-center gap-4">
        <CharacterAvatar name={character.name} appearance={character.appearance} size={64} decorative className="h-16 w-16" />
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-3xl sm:text-4xl">What {character.name} remembers</h1>
            <AiBadge />
          </div>
          <p className="mt-1 text-sm text-muted">
            Notes {character.name} keeps about you to make conversations feel continuous. Only you can see them, and you can delete any of them.
          </p>
        </div>
      </div>

      {memories.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line bg-white/60 p-8 text-center text-muted" data-testid="memories-empty">
          {character.name} doesn&apos;t remember anything about you yet.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-white" data-testid="memory-list">
            {memories.map((m) => (
              <li key={m.id} className="flex items-start gap-3 px-4 py-4 sm:px-6" data-testid="memory-item">
                <span className="mt-0.5 shrink-0 rounded-full bg-paper px-2 py-0.5 text-[11px] text-muted">{KIND_LABEL[m.kind] ?? m.kind}</span>
                <p className="min-w-0 flex-1 break-words">{m.content}</p>
                <form action={deleteMemoryAction}>
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="characterId" value={id} />
                  <button
                    type="submit"
                    aria-label={"Forget: " + m.content}
                    className="shrink-0 rounded-full px-3 py-1.5 text-sm text-muted hover:bg-[#fdecea] hover:text-[#8a1c12]"
                  >
                    Forget
                  </button>
                </form>
              </li>
            ))}
          </ul>
          <div className="flex justify-end">
            <ForgetAllButton characterId={id} name={character.name} />
          </div>
        </>
      )}
      <p className="text-xs text-muted">
        SamIAm never saves email addresses, phone numbers or ID numbers as memories. Deleting a character deletes its memories too.
      </p>
    </div>
  );
}
