import type { BackendMode } from "./types";

type Env = Record<string, string | undefined>;

export function hasSupabaseConfig(env: Env): boolean {
  return Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/**
 * SAMIAM_BACKEND=local|supabase forces a backend. When unset, Supabase is used
 * if configured; otherwise the local dev store keeps the app fully runnable.
 */
export function resolveBackendMode(env: Env): BackendMode {
  const forced = env.SAMIAM_BACKEND?.trim().toLowerCase();
  if (forced === "local") return "local";
  if (forced === "supabase") {
    if (!hasSupabaseConfig(env)) {
      throw new Error("SAMIAM_BACKEND=supabase requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
    }
    return "supabase";
  }
  if (forced) throw new Error("Unknown SAMIAM_BACKEND value: " + forced);
  return hasSupabaseConfig(env) ? "supabase" : "local";
}
