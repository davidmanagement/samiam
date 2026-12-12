import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  err,
  isValidEmail,
  normalizeEmail,
  ok,
  validateDisplayName,
  validatePassword,
  type AppUser,
  type CharacterSummary,
  type CharacterVisibility,
} from "@samiam/shared";
import type { Backend } from "./types";

interface CharacterRow {
  id: string;
  name: string;
  tagline: string | null;
  visibility: CharacterVisibility;
  created_at: string;
}

interface ProfileRow {
  display_name: string | null;
  created_at: string;
}

/** Supabase Auth (email/password) + Postgres with row-level security. Uses only the public anon key. */
export function createSupabaseBackend(url: string, anonKey: string): Backend {
  const client = (accessToken?: string): SupabaseClient =>
    createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: accessToken ? { headers: { Authorization: "Bearer " + accessToken } } : undefined,
    });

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
          .select("id, name, tagline, visibility, created_at")
          .eq("owner_id", ctx.user.id)
          .order("created_at", { ascending: false })
          .returns<CharacterRow[]>();
        if (error) throw new Error("Could not load characters: " + error.message);
        return (data ?? []).map((r) => ({
          id: r.id,
          name: r.name,
          tagline: r.tagline,
          visibility: r.visibility,
          createdAt: r.created_at,
        }));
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
