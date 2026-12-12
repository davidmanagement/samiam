import type { ConversationListItem } from "@samiam/shared";
import Link from "next/link";
import { CharacterAvatar } from "@/components/character-avatar";
import { formatWhen } from "@/lib/format";

export function ConversationList({ items, showCharacter = true }: { items: ConversationListItem[]; showCharacter?: boolean }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-white">
      {items.map((c) => (
        <li key={c.id}>
          <Link href={"/chat/" + c.id} className="flex items-center gap-4 px-4 py-4 transition-colors hover:bg-paper sm:px-6" data-testid="conversation-row">
            {showCharacter && <CharacterAvatar name={c.characterName} appearance={c.characterAppearance} size={48} decorative className="h-12 w-12" />}
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2">
                <span className="truncate font-medium">{showCharacter ? c.characterName : c.title ?? "New conversation"}</span>
                {showCharacter && <span className="rounded-full bg-ink px-1.5 py-px text-[10px] font-semibold uppercase tracking-wider text-paper">AI</span>}
              </p>
              {showCharacter && <p className="truncate text-sm text-muted">{c.title ?? "New conversation"}</p>}
            </div>
            <span className="shrink-0 text-xs text-muted">{formatWhen(c.lastMessageAt ?? c.createdAt)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
