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
import { gotrue } from "../security/gotrue";
import { jwtAal } from "../security/jwt";
import { titleFrom, validateMessageCap } from "./common";
import { appearanceFromRow, characterFromRow, summaryFromRow, toSavePayload, type AppearanceRow, type CharacterRow } from "./mapping";
import type { AuthedContext, Backend, MfaFactor, PassAdmin, SignOutScope } from "./types";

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
    rateLimit: serviceRoleKey
      ? async (key, limit, windowSec) => {
          const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
          const { data, error } = await admin.rpc("rate_limit_hit", { p_key: key, p_limit: limit, p_window_seconds: windowSec });
          if (error || typeof data !== "boolean") return null; // e.g. migration 0008 not run: fail open
          return data;
        }
      : null,
    auth: {
      async signUp({ email, password, displayName }) {
        const normalized = normalizeEmail(email);
        if (!isValidEmail(normalized)) return err("Please enter a valid email address.");
        const pwError = validatePassword(password, { email: normalized, displayName });
        if (pwError) return err(pwError);
        const nameError = validateDisplayName(displayName);
        if (nameError) return err(nameError);
        const { data, error } = await client().auth.signUp({
          email: normalized,
          password,
          options: { data: { display_name: displayName.trim(), age_confirmed: true } },
        });
        if (error) {
          // Never reveal whether an email is already registered: answer exactly as for a new sign-up.
          if (error.code === "user_already_exists") return ok({ status: "confirm-email" as const });
          if (error.code === "weak_password") return err("That password isn't strong enough. Try a longer one made of a few unrelated words.");
          if (error.code === "over_email_send_rate_limit" || error.status === 429) return err("We're sending a lot of email right now. Please try again in a little while.");
          if (error.code === "email_address_invalid") return err("Please enter a valid email address.");
          return err("We couldn't create your account. Please check your details and try again.");
        }
        if (!data.session) return ok({ status: "confirm-email" as const });
        return ok({
          status: "signed-in" as const,
          tokens: { accessToken: data.session.access_token, refreshToken: data.session.refresh_token },
        });
      },

      async signIn(email, password) {
        const { data, error } = await client().auth.signInWithPassword({ email: normalizeEmail(email), password });
        if (error || !data.session) return err("Email or password is incorrect.");
        const tokens = { accessToken: data.session.access_token, refreshToken: data.session.refresh_token };
        const factor = (data.user?.factors ?? []).find((f) => f.factor_type === "totp" && f.status === "verified");
        if (factor && jwtAal(tokens.accessToken) !== "aal2") return ok({ status: "mfa-required" as const, tokens, factorId: factor.id });
        return ok({ status: "signed-in" as const, tokens });
      },

      async verifyPassword(email, password) {
        const { data, error } = await client().auth.signInWithPassword({ email: normalizeEmail(email), password });
        if (error || !data.session) return false;
        // The check created a throwaway session; end it right away so it can't pile up.
        void gotrue(url, anonKey, "/logout?scope=local", { method: "POST", token: data.session.access_token }).catch(() => undefined);
        return true;
      },

      async signOut(tokens, scope: SignOutScope = "local") {
        try {
          await gotrue(url, anonKey, "/logout?scope=" + scope, { method: "POST", token: tokens.accessToken });
        } catch {
          // Token may already be expired; cookies are cleared regardless.
        }
      },

      async getUser(tokens): Promise<AppUser | null> {
        const { data, error } = await client().auth.getUser(tokens.accessToken);
        if (error || !data.user) return null;
        const user = data.user;
        // Two-step login is enforced here, on every request: a first-factor-only session is not a session.
        const hasMfa = (user.factors ?? []).some((f) => f.factor_type === "totp" && f.status === "verified");
        if (hasMfa && jwtAal(tokens.accessToken) !== "aal2") return null;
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

      async mfaFactors(tokens): Promise<MfaFactor[]> {
        const res = await gotrue<{ factors?: { id: string; friendly_name?: string; factor_type: string; status: string }[] }>(url, anonKey, "/user", { token: tokens.accessToken });
        if (!res.ok) return [];
        return (res.json.factors ?? [])
          .filter((f) => f.factor_type === "totp")
          .map((f) => ({ id: f.id, friendlyName: f.friendly_name || "Authenticator app", verified: f.status === "verified" }));
      },

      async mfaEnroll(tokens) {
        // Abandoned, never-verified attempts would block a new enrollment with the same name; remove them first.
        const existing = await this.mfaFactors(tokens);
        for (const f of existing.filter((x) => !x.verified)) {
          await gotrue(url, anonKey, "/factors/" + encodeURIComponent(f.id), { method: "DELETE", token: tokens.accessToken }).catch(() => undefined);
        }
        const name = "Authenticator " + Math.random().toString(36).slice(2, 8);
        const res = await gotrue<{ id?: string; totp?: { qr_code?: string; secret?: string; uri?: string } }>(url, anonKey, "/factors", {
          token: tokens.accessToken,
          body: { factor_type: "totp", friendly_name: name, issuer: "SamIAm" },
        });
        if (!res.ok || !res.json.id || !res.json.totp?.secret) return err("We couldn't start two-step setup. Please try again.");
        return ok({ factorId: res.json.id, secret: res.json.totp.secret, uri: res.json.totp.uri ?? "", qrCode: res.json.totp.qr_code ?? null });
      },

      async mfaVerify(tokens, factorId, code) {
        const bad = err("That code didn't work. Check the code in your app and try again.");
        const clean = code.replace(/\s+/g, "");
        if (!/^\d{6}$/.test(clean)) return bad;
        const challenge = await gotrue<{ id?: string }>(url, anonKey, "/factors/" + encodeURIComponent(factorId) + "/challenge", { method: "POST", token: tokens.accessToken, body: {} });
        if (!challenge.ok || !challenge.json.id) return bad;
        const verified = await gotrue<{ access_token?: string; refresh_token?: string }>(url, anonKey, "/factors/" + encodeURIComponent(factorId) + "/verify", {
          method: "POST",
          token: tokens.accessToken,
          body: { challenge_id: challenge.json.id, code: clean },
        });
        if (!verified.ok || !verified.json.access_token) return bad;
        return ok({ accessToken: verified.json.access_token, refreshToken: verified.json.refresh_token });
      },

      async mfaUnenroll(tokens, factorId) {
        const res = await gotrue(url, anonKey, "/factors/" + encodeURIComponent(factorId), { method: "DELETE", token: tokens.accessToken });
        return res.ok ? ok(undefined) : err("We couldn't turn off two-step login. Please log in again and retry.");
      },

      async changePassword(tokens, newPassword) {
        const res = await gotrue<{ error_code?: string }>(url, anonKey, "/user", { method: "PUT", token: tokens.accessToken, body: { password: newPassword } });
        if (res.ok) return ok(undefined);
        if (res.json.error_code === "same_password") return err("Your new password must be different from the old one.");
        if (res.json.error_code === "weak_password") return err("That password isn't strong enough. Try a longer one made of a few unrelated words.");
        return err("We couldn't change your password. Please log in again and retry.");
      },

      async requestPasswordReset(email, redirectTo) {
        const normalized = normalizeEmail(email);
        if (!isValidEmail(normalized)) return;
        try {
          await gotrue(url, anonKey, "/recover?redirect_to=" + encodeURIComponent(redirectTo), { method: "POST", body: { email: normalized } });
        } catch {
          // Same outcome either way: the caller always shows the same message.
        }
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

      async deleteAccount(ctx) {
        const { error } = await client(ctx.tokens.accessToken).rpc("delete_my_account");
        if (!error) return ok(undefined);
        if (serviceRoleKey) {
          const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
          const res = await admin.auth.admin.deleteUser(ctx.user.id);
          if (!res.error) return ok(undefined);
        }
        return err("Account deletion isn't available right now. Please contact support and we'll delete it for you.");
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
          .neq("provider", "gumroad")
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
    passes: serviceRoleKey ? supabasePasses(url, serviceRoleKey) : null,
    recordSafetyEvent: async (kind, tokens) => {
      // Anonymous aggregate count (D-059): only the kind is sent; the database stores day + kind + count.
      try {
        await client(tokens.accessToken).rpc("record_safety_event", { p_kind: kind });
      } catch {
        // Counting must never affect a conversation (for example before migration 0011 is applied).
      }
    },
  };
}

/** Founding Member Pass storage (migration 0009). Uses the service role key; nothing here is reachable by app users. */
function supabasePasses(url: string, serviceRoleKey: string): PassAdmin {
  const admin = () => createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  return {
    async claim({ userId, keyHash, licenseKey, expiresAt }) {
      const { data, error } = await admin().rpc("claim_founder_pass", { p_user: userId, p_key_hash: keyHash, p_license_key: licenseKey, p_expires: expiresAt });
      if (error) return "error";
      return data === "ok" || data === "already-yours" || data === "taken" || data === "has-active" || data === "revoked" ? data : "error";
    },
    async summary(userId) {
      const { data, error } = await admin()
        .from("pass_redemptions")
        .select("expires_at, revoked_at")
        .eq("user_id", userId)
        .order("expires_at", { ascending: false })
        .limit(1)
        .maybeSingle<{ expires_at: string; revoked_at: string | null }>();
      if (error || !data) return null;
      const status = data.revoked_at ? "revoked" : Date.parse(data.expires_at) > Date.now() ? "active" : "expired";
      return { status, expiresAt: data.expires_at };
    },
    async due(userId, staleBeforeIso) {
      const { data, error } = await admin()
        .from("pass_redemptions")
        .select("key_hash, license_key")
        .eq("user_id", userId)
        .is("revoked_at", null)
        .gt("expires_at", new Date().toISOString())
        .lt("verified_at", staleBeforeIso)
        .limit(1)
        .maybeSingle<{ key_hash: string; license_key: string }>();
      if (error || !data) return null;
      return { keyHash: data.key_hash, licenseKey: data.license_key };
    },
    async touch(keyHash) {
      await admin().from("pass_redemptions").update({ verified_at: new Date().toISOString() }).eq("key_hash", keyHash);
    },
    async revoke(keyHash) {
      await admin().rpc("revoke_founder_pass", { p_key_hash: keyHash });
    },
  };
}
