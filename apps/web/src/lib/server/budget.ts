import { KNOWN_PRICING } from "@samiam/ai-engine";

type Env = Record<string, string | undefined>;

export const DEFAULT_MONTHLY_AI_BUDGET_USD = 10;

/** One recorded AI usage row, as far as the monthly budget cares. */
export interface UsageCostRow {
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
}

const FREE_PROVIDERS = new Set(["standin", "echo"]);

/** Global monthly AI budget in USD (SAMIAM_MONTHLY_AI_BUDGET_USD, default 10). 0 turns real AI off. */
export function monthlyAiBudgetUsd(env: Env = process.env): number {
  const raw = env.SAMIAM_MONTHLY_AI_BUDGET_USD?.trim();
  if (!raw) return DEFAULT_MONTHLY_AI_BUDGET_USD;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000 ? n : DEFAULT_MONTHLY_AI_BUDGET_USD;
}

export function startOfUtcMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function startOfNextUtcMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/**
 * Estimated cost of one usage row in micro-dollars, mirroring public.monthly_ai_spend_usd():
 * the stored cost when present; 0 for free built-in providers; otherwise tokens x list price
 * (unknown models use the highest listed price).
 */
export function usageRowCostMicros(row: UsageCostRow): number {
  if (row.costMicros > 0) return row.costMicros;
  if (FREE_PROVIDERS.has(row.provider)) return 0;
  const price = KNOWN_PRICING[row.model] ?? KNOWN_PRICING["gpt-4.1-mini"];
  return Math.max(0, row.inputTokens) * price.inputPerMillionUsd + Math.max(0, row.outputTokens) * price.outputPerMillionUsd;
}

export function budgetReachedMessage(now: Date): string {
  const date = startOfNextUtcMonth(now).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  return "SamIAm has reached its AI budget for this month, so characters are resting until " + date + ".";
}

export const BUDGET_UNAVAILABLE_MESSAGE =
  "SamIAm can't check its AI budget right now, so characters are resting for a moment. Please try again later.";

export type BudgetStatus = { allowed: true } | { allowed: false; message: string };

/**
 * Decides whether a real AI provider may be called. Fails closed: if this month's spend can't be read,
 * real AI is paused rather than risking spend past the cap.
 */
export async function checkMonthlyBudget(spendUsd: () => Promise<number>, budgetUsd: number, now: Date): Promise<BudgetStatus> {
  let spent: number;
  try {
    spent = await spendUsd();
  } catch {
    return { allowed: false, message: BUDGET_UNAVAILABLE_MESSAGE };
  }
  if (!Number.isFinite(spent) || spent >= budgetUsd) return { allowed: false, message: budgetReachedMessage(now) };
  return { allowed: true };
}
