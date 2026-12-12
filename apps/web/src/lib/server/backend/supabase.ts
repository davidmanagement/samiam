import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  err,
  isValidEmail,
  normalizeEmail,
  ok,
  validateDisplayName,
  validatePassword,
  type AppUser,
  type Character,
  type CharacterInput,
  type CharacterSummary,
  type ChatMessageRecord,
  type Conversation,
  type ConversationListItem,
  type MemoryItem,
} from "@samiam/shared";
import { getPlan, isPlanId, type PlanId, type SubscriptionRecord } from "@samiam/payments";
import { titleFrom, validateMessageCap } from "./common";
import { appearanceFromRow, characterFromRow, summaryFromRow, toSavePayload, type AppearanceRow, type CharacterRow } from "./mapping";
import type { AuthedContext, Backend } from "./types";

interface ProfileRow {
  display_name: string | null;
  created_at: string;
  daily_message_cap: number | null;
}

interface ConversationRow {
  id: string;
  character_id: string;
  title: string | null;
  summary: string | null;
  summarized_count: number;
  created_at: string;
  last_message_at: string | null;
  characters?: { name: string; character_appearances?: AppearanceRow | AppearanceRow[] | null } | null;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  created_at: string;
}

interface MemoryRow {
  id: string;
  character_id: string;
  conversation_id: string | null;
  kind: MemoryItem["kind"];
  key: string | null;
  content: string;
  importance: number;
  created_at: string;
}

const CONVERSATION_COLUMNS = "id, character_id, title, summary, summarized_count, created_at, last_message_at";
const MEMORY_COLUMNS = "id, character_id, conversation_id, kind, key, content, importance, created_at";

const toConversation = (r: ConversationRow): Conversation => ({
  id: r.id,
  characterId: r.character_id,
  title: r.title,
  summary: r.summary,
  summarizedCount: r.summarized_count ?? 0,
  createdAt: r.created_at,
  lastMessageAt: r.last_message_at,
});

const toMessage = (r: MessageRow): ChatMessageRecord => ({
  id: r.id,
  conversationId: r.conversation_id,
  role: r.role === "user" ? "user" : "assistant",
  content: r.content,
  createdAt: r.created_at,
});

const toMemory = (r: MemoryRow): MemoryItem => ({
  id: r.id,
  characterId: r.character_id,
  conversationId: r.conversation_id,
  kind: r.kind,
  key: r.key,
  content: r.content,
  importance: r.importance,
  createdAt: r.created_at,
});

const CHARACTER_SELECT = "id, name, tagline, visibility, created_at, updated_at, character_personalities(*), character_appearances(*), voice_configs(*)";

function friendlySaveError(message: string): string {
  if (message.includes("character_limit_reached")) return "You've reached the limit of 20 characters. Delete one to make room.";
  if (message.includes("character_not_found")) return "That character no longer exists.";
  return "Could not save your character. Please try again.";
}

/**
 * Supabase Auth (email/password) + Postgres with row-level security. User requests use only the public anon key
 * plus the user's own token. The service role key (optional) is used ONLY by the Stripe webhook to write subscriptions.
 */
export function createSupabaseBackend(url: string, anonKey: string, serviceRoleKey?: string): Backend {
  const client = (accessToken?: string): SupabaseClient =>
    createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: accessToken ? { headers: { Authorization: "Bearer " + accessToken } } : undefined,
    });

  const fetchCharacter = async (ctx: AuthedContext, id: string): Promise<Character | null> => {
    const { data, error } = await client(ctx.tokens.accessToken)
      .from("characters")
      .select(CHARACTER_SELECT)
      .eq("id", id)
      .eq("owner_id", ctx.user.id)
      .maybeSingle<CharacterRow>();
    if (error) throw new Error("Could not load character: " + error.message);
    return data ? characterFromRow(data) : null;
  };

  const save = async (ctx: AuthedContext, id: string | null, input: CharacterInput) => {
    const { data, error } = await client(ctx.tokens.accessToken).rpc("save_character", { p_id: id, p: toSavePayload(input) });
    if (error) return err(friendlySaveError(error.message));
    const saved = await fetchCharacter(ctx, String(data));
    return saved ? ok(saved) : err("Saved, but could not reload the character.");
  };

  return {
    mode: "supabase",
    auth: {
      async signUp({ email, password, displayName }) {
        const normalized = normalizeEmail(email);
        if (!isValidEmail(normalized)) return err("Please enter a valid email address.");
        const pwError = validatePassword(password);
        if (pwError) return err(pwError);
        const nameError = validateDisplayName(displayName);
        if (nameError) return err(nameError);
        const { data, error } = await client().auth.signUp({
          email: normalized,
          password,
          options: { data: { display_name: displayName.trim(), age_confirmed: true } },
        });
        if (error) return err(error.message);
        if (!data.session) return ok({ status: "confirm-email" as const });
        return ok({
          status: "signed-in" as const,
          tokens: { accessToken: data.session.access_token, refreshToken: data.session.refresh_token },
        });
      },

      async signIn(email, password) {
        const { data, error } = await client().auth.signInWithPassword({ email: normalizeEmail(email), password });
        if (error || !data.session) return err("Email or password is incorrect.");
        return ok({ accessToken: data.session.access_token, refreshToken: data.session.refresh_token });
      },

      async signOut(tokens) {
        try {
          await client().auth.admin.signOut(tokens.accessToken);
        } catch {
          // Token may already be expired; cookies are cleared regardless.
        }
      },

      async getUser(tokens): Promise<AppUser | null> {
        const { data, error } = await client().auth.getUser(tokens.accessToken);
        if (error || !data.user) return null;
        const user = data.user;
        const { data: profile } = await client(tokens.accessToken)
          .from("profiles")
          .select("display_name, created_at, daily_message_cap")
          .eq("id", user.id)
          .maybeSingle<ProfileRow>();
        const meta = (user.user_metadata ?? {}) as { display_name?: string };
        return {
          id: user.id,
          email: user.email ?? "",
          displayName: profile?.display_name ?? meta.display_name ?? (user.email ?? "").split("@")[0],
          createdAt: profile?.created_at ?? user.created_at,
          dailyMessageCap: profile?.daily_message_cap ?? null,
        };
      },
    },
    data: {
      async listCharacters(ctx): Promise<CharacterSummary[]> {
        const { data, error } = await client(ctx.tokens.accessToken)
          .from("characters")
          .select(CHARACTER_SELECT)
          .eq("owner_id", ctx.user.id)
          .order("created_at", { ascending: false })
          .returns<CharacterRow[]>();
        if (error) throw new Error("Could not load characters: " + error.message);
        return (data ?? []).map(summaryFromRow);
      },

      getCharacter: fetchCharacter,

      createCharacter: (ctx, input) => save(ctx, null, input),

      updateCharacter: (ctx, id, input) => save(ctx, id, input),

      async deleteCharacter(ctx, id) {
        const { data, error } = await client(ctx.tokens.accessToken)
          .from("characters")
          .delete()
          .eq("id", id)
          .eq("owner_id", ctx.user.id)
          .select("id");
        if (error) return err("Could not delete the character. Please try again.");
        return data && data.length > 0 ? ok(undefined) : err("That character no longer exists.");
      },

      async updateProfile(ctx, patch) {
        const update: { display_name?: string; daily_message_cap?: number | null } = {};
        if (patch.displayName !== undefined) {
          const nameError = validateDisplayName(patch.displayName);
          if (nameError) return err(nameError);
          update.display_name = patch.displayName.trim();
        }
        if (patch.dailyMessageCap !== undefined) {
          const capError = validateMessageCap(patch.dailyMessageCap);
          if (capError) return err(capError);
          update.daily_message_cap = patch.dailyMessageCap;
        }
        const { error } = await client(ctx.tokens.accessToken).from("profiles").update(update).eq("id", ctx.user.id);
        if (error) return err("Could not save your profile.");
        return ok({
          ...ctx.user,
          ...(update.display_name !== undefined ? { displayName: update.display_name } : {}),
          ...(patch.dailyMessageCap !== undefined ? { dailyMessageCap: patch.dailyMessageCap } : {}),
        });
      },

      async listConversations(ctx, characterId): Promise<ConversationListItem[]> {
        let query = client(ctx.tokens.accessToken)
          .from("conversations")
          .select(CONVERSATION_COLUMNS + ", characters(name, character_appearances(*))")
          .eq("user_id", ctx.user.id);
        if (characterId) query = query.eq("character_id", characterId);
        const { data, error } = await query
          .order("last_message_at", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false })
          .returns<ConversationRow[]>();
        if (error) throw new Error("Could not load conversations: " + error.message);
        return (data ?? [])
          .filter((r) => r.characters)
          .map((r) => {
            const app = r.characters?.character_appearances;
            return {
              ...toConversation(r),
              characterName: r.characters?.name ?? "",
              characterAppearance: appearanceFromRow(Array.isArray(app) ? app[0] : app),
            };
          });
      },

      async createConversation(ctx, characterId) {
        const { data, error } = await client(ctx.tokens.accessToken)
          .from("conversations")
          .insert({ user_id: ctx.user.id, character_id: characterId })
          .select(CONVERSATION_COLUMNS)
          .single<ConversationRow>();
        if (error || !data) return err("Could not start a conversation. Please try again.");
        return ok(toConversation(data));
      },

      async getConversation(ctx, id) {
        const { data, error } = await client(ctx.tokens.accessToken)
          .from("conversations")
          .select(CONVERSATION_COLUMNS)
          .eq("id", id)
          .eq("user_id", ctx.user.id)
          .maybeSingle<ConversationRow>();
        if (error) throw new Error("Could not load conversation: " + error.message);
        return data ? toConversation(data) : null;
      },

      async deleteConversation(ctx, id) {
        const { data, error } = await client(ctx.tokens.accessToken)
          .from("conversations")
          .delete()
          .eq("id", id)
          .eq("user_id", ctx.user.id)
          .select("id");
        if (error) return err("Could not delete the conversation. Please try again.");
        return data && data.length > 0 ? ok(undefined) : err("That conversation no longer exists.");
      },

      async listMessages(ctx, conversationId) {
        const { data, error } = await client(ctx.tokens.accessToken)
          .from("messages")
          .select("id, conversation_id, role, content, created_at")
          .eq("conversation_id", conversationId)
          .in("role", ["user", "assistant"])
          .order("created_at", { ascending: true })
          .returns<MessageRow[]>();
        if (error) throw new Error("Could not load messages: " + error.message);
        return (data ?? []).map(toMessage);
      },

      async appendMessage(ctx, conversationId, message) {
        const db = client(ctx.tokens.accessToken);
        const { data, error } = await db
          .from("messages")
          .insert({
            conversation_id: conversationId,
            role: message.role,
            content: message.content.slice(0, 8000),
            input_tokens: message.inputTokens ?? null,
            output_tokens: message.outputTokens ?? null,
            cost_micros: message.costMicros ?? null,
          })
          .select("id, conversation_id, role, content, created_at")
          .single<MessageRow>();
        if (error || !data) return err("Could not save the message. Please try again.");
        await db.from("conversations").update({ last_message_at: data.created_at }).eq("id", conversationId);
        if (message.role === "user") {
          await db.from("conversations").update({ title: titleFrom(message.content) }).eq("id", conversationId).is("title", null);
        }
        return ok(toMessage(data));
      },

      async updateConversationSummary(ctx, conversationId, summary, summarizedCount) {
        const { error } = await client(ctx.tokens.accessToken)
          .from("conversations")
          .update({ summary: summary.slice(0, 2000), summarized_count: summarizedCount })
          .eq("id", conversationId)
          .eq("user_id", ctx.user.id);
        return error ? err("Could not save the conversation summary.") : ok(undefined);
      },

      async listMemories(ctx, characterId) {
        const { data, error } = await client(ctx.tokens.accessToken)
          .from("memory_records")
          .select(MEMORY_COLUMNS)
          .eq("user_id", ctx.user.id)
          .eq("character_id", characterId)
          .order("created_at", { ascending: false })
          .returns<MemoryRow[]>();
        if (error) throw new Error("Could not load memories: " + error.message);
        return (data ?? []).map(toMemory);
      },

      async saveMemory(ctx, memory) {
        const db = client(ctx.tokens.accessToken);
        if (memory.key) {
          await db.from("memory_records").delete().eq("user_id", ctx.user.id).eq("character_id", memory.characterId).eq("key", memory.key);
        }
        const { data, error } = await db
          .from("memory_records")
          .insert({
            user_id: ctx.user.id,
            character_id: memory.characterId,
            conversation_id: memory.conversationId,
            kind: memory.kind,
            key: memory.key,
            content: memory.content.slice(0, 500),
            importance: memory.importance,
          })
          .select(MEMORY_COLUMNS)
          .single<MemoryRow>();
        if (error || !data) return err("Could not save the memory.");
        return ok(toMemory(data));
      },

      async deleteMemory(ctx, id) {
        const { data, error } = await client(ctx.tokens.accessToken)
          .from("memory_records")
          .delete()
          .eq("id", id)
          .eq("user_id", ctx.user.id)
          .select("id");
        if (error) return err("Could not forget that memory. Please try again.");
        return data && data.length > 0 ? ok(undefined) : err("That memory was already forgotten.");
      },

      async clearMemories(ctx, characterId) {
        const { data, error } = await client(ctx.tokens.accessToken)
          .from("memory_records")
          .delete()
          .eq("user_id", ctx.user.id)
          .eq("character_id", characterId)
          .select("id");
        if (error) return err("Could not clear memories. Please try again.");
        return ok(data?.length ?? 0);
      },

      async recordUsage(ctx, usage) {
        const { error } = await client(ctx.tokens.accessToken).rpc("record_chat_usage", {
          p_conversation_id: usage.conversationId,
          p_kind: usage.kind,
          p_cost_micros: usage.costMicros,
          p_metadata: {
            provider: usage.provider,
            model: usage.model,
            input_tokens: usage.inputTokens,
            output_tokens: usage.outputTokens,
            message_id: usage.messageId,
          },
        });
        return error ? err("Could not record usage.") : ok(undefined);
      },

      async countChatUsageSince(ctx, since) {
        const { count, error } = await client(ctx.tokens.accessToken)
          .from("usage_transactions")
          .select("id", { count: "exact", head: true })
          .eq("user_id", ctx.user.id)
          .eq("kind", "chat")
          .gte("created_at", since.toISOString());
        if (error) throw new Error("Could not check usage: " + error.message);
        return count ?? 0;
      },

      async monthlyAiSpendUsd(ctx) {
        // SECURITY DEFINER function: returns only the app-wide total for the current UTC month.
        const { data, error } = await client(ctx.tokens.accessToken).rpc("monthly_ai_spend_usd");
        if (error) throw new Error("Could not check the monthly AI budget: " + error.message);
        const n = typeof data === "string" ? Number(data) : data;
        if (typeof n !== "number" || !Number.isFinite(n)) throw new Error("Could not check the monthly AI budget.");
        return n;
      },

      async reserveTtsChars(ctx, chars, cap) {
        // Atomic check-and-record in the database (migration 0006).
        const { data, error } = await client(ctx.tokens.accessToken).rpc("reserve_tts_chars", { p_chars: chars, p_cap: cap });
        if (error) return "unavailable";
        const n = typeof data === "string" ? Number(data) : data;
        if (typeof n !== "number" || !Number.isFinite(n)) return "unavailable";
        return n < 0 ? "cap" : "ok";
      },

      async getPlan(ctx): Promise<PlanId> {
        // SECURITY DEFINER function from migration 0007; any failure means Free.
        const { data, error } = await client(ctx.tokens.accessToken).rpc("current_plan");
        if (error) return "free";
        return isPlanId(data) ? data : "free";
      },

      async getSubscription(ctx) {
        const { data, error } = await client(ctx.tokens.accessToken)
          .from("subscriptions")
          .select("plan, status, customer_ref, current_period_end")
          .eq("user_id", ctx.user.id)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle<{ plan: string; status: SubscriptionRecord["status"]; customer_ref: string | null; current_period_end: string | null }>();
        if (error || !data) return null;
        return { plan: getPlan(data.plan).id, status: data.status, customerRef: data.customer_ref ?? null, currentPeriodEnd: data.current_period_end };
      },

      async userMonthlyAiSpendUsd(ctx) {
        const { data, error } = await client(ctx.tokens.accessToken).rpc("my_monthly_ai_spend_usd");
        if (error) throw new Error("Could not check this user's AI usage: " + error.message);
        const n = typeof data === "string" ? Number(data) : data;
        if (typeof n !== "number" || !Number.isFinite(n)) throw new Error("Could not check this user's AI usage.");
        return n;
      },
    },
    billing: serviceRoleKey
      ? {
          async saveSubscription(record: SubscriptionRecord) {
            const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
            const { error } = await admin.from("subscriptions").upsert(
              {
                user_id: record.userId,
                plan: record.plan,
                status: record.status,
                provider: "stripe",
                provider_ref: record.providerRef,
                customer_ref: record.customerRef,
                price_id: record.priceId,
                current_period_end: record.currentPeriodEnd,
              },
              { onConflict: "provider,provider_ref" },
            );
            if (error) throw new Error("Could not save the subscription.");
          },
        }
      : null,
  };
}
