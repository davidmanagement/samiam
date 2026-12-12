import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { deleteConversationAction } from "@/app/actions/chat";
import { ChatRoom } from "@/components/chat/chat-room";
import { getChatProvider, globalDailyCap, startOfUtcDay } from "@/lib/server/ai";
import { capFor } from "@/lib/server/chat";
import { planFor } from "@/lib/server/plan";
import { getBackend } from "@/lib/server/backend";
import { requireContext } from "@/lib/server/session";

export const metadata: Metadata = { title: "Chat" };
export const dynamic = "force-dynamic";

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireContext();
  if (!ID_RE.test(id)) notFound();
  const data = getBackend().data;
  const conversation = await data.getConversation(ctx, id);
  if (!conversation) notFound();
  const [character, messages, used, plan] = await Promise.all([
    data.getCharacter(ctx, conversation.characterId),
    data.listMessages(ctx, id),
    data.countChatUsageSince(ctx, startOfUtcDay(new Date())),
    planFor(ctx),
  ]);
  if (!character) notFound();
  return (
    <div>
      <ChatRoom
        conversationId={id}
        character={{ id: character.id, name: character.name, appearance: character.appearance, voicePresetId: character.voice.presetId }}
        initialMessages={messages}
        used={used}
        cap={capFor(ctx, globalDailyCap(), plan)}
        standIn={getChatProvider().isStandIn}
      />
      <form action={deleteConversationAction} className="mx-auto mt-6 max-w-3xl text-right">
        <input type="hidden" name="id" value={id} />
        <button type="submit" className="rounded-full px-3 py-2 text-xs text-muted hover:bg-white hover:text-[#8a1c12]">
          Delete this conversation
        </button>
      </form>
    </div>
  );
}
