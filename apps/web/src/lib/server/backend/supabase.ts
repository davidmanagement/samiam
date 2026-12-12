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
} from "@samiam/shared";
import { characterFromRow, summaryFromRow, toSavePayload, type CharacterRow } from "./mapping";
import type { AuthedContext, Backend } from "./types";

interface ProfileRow {
  display_name: string | null;
  created_at: string;
}

const CHARACTER_SELECT = "id, name, tagline, visibility, created_at, updated_at, character_personalities(*), character_appearances(*), voice_configs(*)";

function friendlySaveError(message: string): string {
  if (message.includes("character_limit_reached")) return "You've reached the limit of 20 characters. Delete one to make room.";
  if (message.includes("character_not_found")) return "That character no longer exists.";
  return "Could not save your character. Please try again.";
}

/** Supabase Auth (email/password) + Postgres with row-level security. Uses only the public anon key. */
export function createSupabaseBackend(url: string, anonKey: string): Backend {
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
          .select("display_name, created_at")
          .eq("id", user.id)
          .maybeSingle<ProfileRow>();
        const meta = (user.user_metadata ?? {}) as { display_name?: string };
        return {
          id: user.id,
          email: user.email ?? "",
          displayName: profile?.display_name ?? meta.display_name ?? (user.email ?? "").split("@")[0],
          createdAt: profile?.created_at ?? user.created_at,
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
        const nameError = validateDisplayName(patch.displayName);
        if (nameError) return err(nameError);
        const displayName = patch.displayName.trim();
        const { error } = await client(ctx.tokens.accessToken)
          .from("profiles")
          .update({ display_name: displayName })
          .eq("id", ctx.user.id);
        if (error) return err("Could not save your profile.");
        return ok({ ...ctx.user, displayName });
      },
    },
  };
}
