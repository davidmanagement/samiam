import type { AuthedContext, Backend } from "./backend";

/**
 * Everything SamIAm stores about the signed-in user, as plain JSON they can keep (privacy: data portability).
 * Read through the same row-level-security-protected adapters as the app, so it can only ever contain the user's own data.
 * Never includes passwords, tokens, or other users' data.
 */
export async function buildAccountExport(backend: Backend, ctx: AuthedContext, now: Date = new Date()) {
  const data = backend.data;
  const summaries = await data.listCharacters(ctx);
  const characters = (await Promise.all(summaries.map((c) => data.getCharacter(ctx, c.id)))).filter((c) => c !== null);
  const conversationList = await data.listConversations(ctx);
  const conversations = await Promise.all(
    conversationList.map(async (c) => ({
      id: c.id,
      characterId: c.characterId,
      characterName: c.characterName,
      title: c.title,
      summary: c.summary,
      createdAt: c.createdAt,
      lastMessageAt: c.lastMessageAt,
      messages: (await data.listMessages(ctx, c.id)).map((m) => ({ id: m.id, role: m.role, content: m.content, createdAt: m.createdAt })),
    })),
  );
  const memories = (await Promise.all(summaries.map((c) => data.listMemories(ctx, c.id)))).flat();
  const subscription = await data.getSubscription(ctx).catch(() => null);
  return {
    exportedAt: now.toISOString(),
    format: "samiam-export-v1",
    account: {
      id: ctx.user.id,
      email: ctx.user.email,
      displayName: ctx.user.displayName,
      createdAt: ctx.user.createdAt,
      dailyMessageCap: ctx.user.dailyMessageCap,
    },
    subscription: subscription ? { plan: subscription.plan, status: subscription.status, currentPeriodEnd: subscription.currentPeriodEnd } : null,
    characters,
    conversations,
    memories,
  };
}
