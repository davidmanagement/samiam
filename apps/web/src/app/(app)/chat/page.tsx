import type { Metadata } from "next";
import Link from "next/link";
import { ConversationList } from "@/components/chat/conversation-list";
import { getBackend } from "@/lib/server/backend";
import { requireContext } from "@/lib/server/session";

export const metadata: Metadata = { title: "Chats" };

export default async function ChatsPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const ctx = await requireContext();
  const [{ deleted }, conversations] = await Promise.all([searchParams, getBackend().data.listConversations(ctx)]);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-4xl">Chats</h1>
        <p className="mt-2 text-muted">Your conversations with your AI characters. Only you can see them.</p>
      </div>
      {deleted && (
        <p className="rounded-2xl bg-accent-soft px-4 py-3 text-sm" role="status" data-testid="deleted-notice">
          Conversation deleted.
        </p>
      )}
      {conversations.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line bg-white/60 p-10 text-center">
          <p className="font-display text-2xl">No conversations yet</p>
          <p className="mt-2 text-sm text-muted">Open one of your characters and start a conversation.</p>
          <Link href="/dashboard" className="mt-5 inline-block rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper hover:bg-accent">
            Go to characters
          </Link>
        </div>
      ) : (
        <ConversationList items={conversations} />
      )}
    </div>
  );
}
