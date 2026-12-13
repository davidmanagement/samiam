import path from "node:path";
import { createLocalBackend } from "./local";
import { resolveBackendMode } from "./mode";
import { createSupabaseBackend } from "./supabase";
import type { Backend } from "./types";

export type { AuthedContext, Backend, BackendMode, BillingAdmin, PassAdmin, PassSummary, SessionTokens, SubscriptionSummary } from "./types";

let backend: Backend | undefined;

export function localStorePath(env: Record<string, string | undefined> = process.env): string {
  if (env.SAMIAM_LOCAL_DB_PATH) return env.SAMIAM_LOCAL_DB_PATH;
  // Serverless hosts only allow writes to /tmp (and wipe it). Local mode there is demo-only.
  if (env.VERCEL) return "/tmp/samiam-dev.json";
  return path.join(process.cwd(), ".data", "samiam-dev.json");
}

/** Returns the configured backend. Swap local <-> Supabase with env vars only. */
export function getBackend(): Backend {
  if (backend) return backend;
  const mode = resolveBackendMode(process.env);
  backend =
    mode === "supabase"
      ? createSupabaseBackend(
          process.env.NEXT_PUBLIC_SUPABASE_URL as string,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
          process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined,
        )
      : createLocalBackend(localStorePath());
  return backend;
}
