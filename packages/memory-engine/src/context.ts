import type { CompleteFn } from "./extract";

export interface ContextTurn {
  role: "user" | "assistant";
  content: string;
}

export interface RankableMemory {
  content: string;
  importance: number;
  createdAt: string;
  key?: string | null;
}

const terms = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));

/** Identity (the user's name) is always included; the rest ranks by keyword overlap, importance, then recency. */
export function rankMemories<T extends RankableMemory>(items: T[], query: string, limit = 8): T[] {
  const q = terms(query);
  const scored = items.map((item) => {
    let overlap = 0;
    for (const t of terms(item.content)) if (q.has(t)) overlap++;
    const identity = item.key === "name" ? 1000 : 0;
    return { item, score: identity + overlap * 10 + item.importance, time: Date.parse(item.createdAt) || 0 };
  });
  scored.sort((a, b) => b.score - a.score || b.time - a.time);
  return scored.slice(0, limit).map((s) => s.item);
}

export interface AssembleOptions {
  system: string;
  history: ContextTurn[];
  budgetTokens: number;
  estimate?: (text: string) => number;
}

export interface AssembledContext {
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  /** Oldest turns that did not fit; summarize them and advance the conversation's summarized count. */
  overflow: ContextTurn[];
  tokens: number;
}

const defaultEstimate = (text: string) => Math.ceil(text.length / 4) + 4;

/**
 * Token-budget context management. If everything fits, everything is sent. If not, only the newest turns
 * that fit in 60% of the remaining budget are kept (so summarization happens in chunks, not every turn).
 */
export function assembleContext(options: AssembleOptions): AssembledContext {
  const estimate = options.estimate ?? defaultEstimate;
  const systemTokens = estimate(options.system);
  const sizes = options.history.map((t) => estimate(t.content));
  const total = sizes.reduce((a, b) => a + b, 0);
  let keepFrom = 0;
  if (systemTokens + total > options.budgetTokens) {
    const target = Math.max(0, (options.budgetTokens - systemTokens) * 0.6);
    let used = 0;
    keepFrom = options.history.length;
    while (keepFrom > 0 && used + sizes[keepFrom - 1] <= target) {
      keepFrom--;
      used += sizes[keepFrom];
    }
    // Always keep the newest turn so the model sees what it is answering.
    if (keepFrom === options.history.length && keepFrom > 0) keepFrom--;
  }
  const kept = options.history.slice(keepFrom);
  return {
    messages: [{ role: "system", content: options.system }, ...kept.map((t) => ({ role: t.role, content: t.content }))],
    overflow: options.history.slice(0, keepFrom),
    tokens: systemTokens + sizes.slice(keepFrom).reduce((a, b) => a + b, 0),
  };
}

export interface Summarizer {
  readonly id: string;
  summarize(previous: string | null, turns: ContextTurn[], characterName: string): Promise<string>;
}

export const SUMMARY_MAX = 1200;

/** Free summarizer: keeps the gist of what the user said, newest last, within a fixed size. */
export class HeuristicSummarizer implements Summarizer {
  readonly id = "heuristic";
  async summarize(previous: string | null, turns: ContextTurn[]): Promise<string> {
    const points = turns
      .filter((t) => t.role === "user")
      .map((t) => {
        const s = t.content.replace(/\s+/g, " ").trim();
        return s.length > 90 ? s.slice(0, 87).trimEnd() + "..." : s;
      });
    let text = (previous ? previous + " " : "Earlier, the user said: ") + points.map((p) => "\u201c" + p + "\u201d").join("; ");
    if (text.length > SUMMARY_MAX) text = "..." + text.slice(text.length - SUMMARY_MAX + 3);
    return text;
  }
}

export class ModelSummarizer implements Summarizer {
  readonly id = "model";
  constructor(private readonly complete: CompleteFn, private readonly fallback: Summarizer = new HeuristicSummarizer()) {}

  async summarize(previous: string | null, turns: ContextTurn[], characterName: string): Promise<string> {
    try {
      const transcript = turns.map((t) => (t.role === "user" ? "User: " : characterName + ": ") + t.content).join("\n");
      const out = await this.complete(
        "Summarize this chat between a user and the AI character " + characterName + " in under 150 words, third person, keeping facts the user shared and open threads. Do not include contact details or ID numbers. Return only the summary.",
        (previous ? "Earlier summary:\n" + previous + "\n\n" : "") + "New turns:\n" + transcript,
      );
      const clean = out.replace(/\s+/g, " ").trim();
      return clean ? clean.slice(0, SUMMARY_MAX) : this.fallback.summarize(previous, turns, characterName);
    } catch {
      return this.fallback.summarize(previous, turns, characterName);
    }
  }
}
