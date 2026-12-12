import { MEMORY_CONTENT_MAX } from "@samiam/shared";
import type { MemoryKind } from "./index";

export interface MemoryCandidate {
  kind: MemoryKind;
  /** Stable slot (for example "name"); a newer value replaces an older one. null = free-form. */
  key: string | null;
  content: string;
  importance: number;
}

export interface ExtractionInput {
  userMessage: string;
  assistantReply: string;
  known: string[];
}

export interface MemoryExtractor {
  readonly id: string;
  extract(input: ExtractionInput): Promise<MemoryCandidate[]>;
}

/** A single prompt-in, text-out call to a model. Keeps this package free of any vendor dependency. */
export type CompleteFn = (system: string, user: string) => Promise<string>;

const PERSONAL_DATA = [/[\w.+-]+@[\w-]+\.[\w.]+/, /\+?\d[\d\s().-]{7,}\d/, /\b\d{3}-\d{2}-\d{4}\b/, /\b\d{1,5}\s+\w+\s+(street|st|avenue|ave|road|rd|lane|ln|drive|dr)\b/i];
const NOT_A_VALUE = /^(you|it|that|this|them|him|her|to|a|an|the|so|very|really)$/i;
const NAME_STOPWORDS = new Set(["later", "back", "maybe", "when", "if", "tomorrow", "now", "crazy", "anytime", "whatever", "sometime", "please", "a", "an", "the", "just", "not", "so", "very"]);

export function containsPersonalData(text: string): boolean {
  return PERSONAL_DATA.some((re) => re.test(text));
}

function clip(value: string): string {
  const first = value.split(/\s+(?:and|but|because|so|which|though)\s+|[,.;!?\n]/)[0] ?? "";
  return first.replace(/\s+(too|also|a lot|very much|so much)$/i, "").replace(/\s+/g, " ").trim().slice(0, 60);
}

const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);

/** Keeps only safe, short, third-person memory text. */
export function sanitizeCandidate(c: MemoryCandidate): MemoryCandidate | null {
  const content = c.content.replace(/\s+/g, " ").trim().slice(0, MEMORY_CONTENT_MAX);
  if (content.length < 8 || containsPersonalData(content)) return null;
  const kind: MemoryKind = ["fact", "preference", "event", "summary"].includes(c.kind) ? c.kind : "fact";
  const key = c.key ? slug(c.key) || null : null;
  return { kind, key, content, importance: Math.min(5, Math.max(1, Math.round(c.importance || 3))) };
}

/** Free, deterministic fact extraction from the user's own words. Never stores ages, contact details or IDs. */
export function extractFactsHeuristic(text: string): MemoryCandidate[] {
  const out: MemoryCandidate[] = [];
  const add = (c: MemoryCandidate) => {
    const clean = sanitizeCandidate(c);
    if (clean && !out.some((o) => o.content === clean.content || (clean.key && o.key === clean.key))) out.push(clean);
  };
  const name = /\b(?:[Mm]y name is|[Cc]all me|I'm called|I am called)\s+([A-Za-z][a-zA-Z'-]{1,30})/.exec(text);
  if (name && !NAME_STOPWORDS.has(name[1].toLowerCase())) add({ kind: "fact", key: "name", content: "The user's name is " + upperFirst(name[1]) + ".", importance: 5 });
  const live = /\bi (?:live|am living|'m living) in ([^.,!?\n]{2,60})/i.exec(text);
  if (live && clip(live[1])) add({ kind: "fact", key: "location", content: "The user lives in " + clip(live[1]) + ".", importance: 4 });
  const from = /\bi(?:'m| am) from ([^.,!?\n]{2,60})/i.exec(text);
  if (from && clip(from[1])) add({ kind: "fact", key: "hometown", content: "The user is from " + clip(from[1]) + ".", importance: 3 });
  const job = /\b(?:i work as|my job is|i'm working as|i am working as)\s+(?:an?\s+)?([^.,!?\n]{2,60})/i.exec(text);
  if (job && clip(job[1])) add({ kind: "fact", key: "job", content: "The user works as " + clip(job[1]) + ".", importance: 4 });
  const fav = /\bmy fav(?:ou|o)rite ([a-z ]{2,24}?) is ([^.,!?\n]{2,60})/i.exec(text);
  if (fav && clip(fav[2])) add({ kind: "preference", key: "favorite-" + slug(fav[1]), content: "The user's favorite " + fav[1].toLowerCase().trim() + " is " + clip(fav[2]) + ".", importance: 3 });
  const pet = /\bi have an? (dog|cat|puppy|kitten|bird|parrot|rabbit|bunny|hamster|horse|fish|turtle|lizard|snake)(?: (?:named|called) ([A-Z][a-zA-Z'-]{1,20}))?/i.exec(text);
  if (pet) add({ kind: "fact", key: "pet-" + pet[1].toLowerCase(), content: "The user has a " + pet[1].toLowerCase() + (pet[2] ? " named " + upperFirst(pet[2]) : "") + ".", importance: 3 });
  const likes = /\bi (?:really |absolutely )?(?:love|like|enjoy|adore)\s+([^.,!?\n]{2,60})/i.exec(text);
  if (likes && clip(likes[1]) && !NOT_A_VALUE.test(clip(likes[1]).split(" ")[0])) {
    add({ kind: "preference", key: null, content: "The user likes " + clip(likes[1]) + ".", importance: 3 });
  }
  const dislikes = /\bi (?:really )?(?:hate|dislike|can't stand|cannot stand|don't like|do not like)\s+([^.,!?\n]{2,60})/i.exec(text);
  if (dislikes && clip(dislikes[1]) && !NOT_A_VALUE.test(clip(dislikes[1]).split(" ")[0])) {
    add({ kind: "preference", key: null, content: "The user dislikes " + clip(dislikes[1]) + ".", importance: 3 });
  }
  return out;
}

export class HeuristicMemoryExtractor implements MemoryExtractor {
  readonly id = "heuristic";
  async extract(input: ExtractionInput): Promise<MemoryCandidate[]> {
    return extractFactsHeuristic(input.userMessage);
  }
}

const EXTRACT_SYSTEM = [
  "You extract durable facts about the USER (not the character) from one chat exchange.",
  "Return ONLY a JSON array. Each item: {\"key\": string|null, \"kind\": \"fact\"|\"preference\"|\"event\", \"content\": string, \"importance\": 1-5}.",
  "Write content in the third person, starting with \"The user\". Use key \"name\" for the user's name, \"location\", \"job\", or null.",
  "Never include email addresses, phone numbers, street addresses, ID numbers, passwords, age, health details or anything about a third party.",
  "Skip facts already known. Return [] if there is nothing worth remembering.",
].join("\n");

/** Provider-backed extraction. Falls back to the heuristic if the model call or its JSON fails. */
export class ModelMemoryExtractor implements MemoryExtractor {
  readonly id = "model";
  constructor(private readonly complete: CompleteFn, private readonly fallback: MemoryExtractor = new HeuristicMemoryExtractor()) {}

  async extract(input: ExtractionInput): Promise<MemoryCandidate[]> {
    if (!/\b(i|i'm|i am|my|me|mine)\b/i.test(input.userMessage)) return [];
    try {
      const raw = await this.complete(
        EXTRACT_SYSTEM,
        "Already known:\n" + (input.known.map((k) => "- " + k).join("\n") || "(nothing)") + "\n\nUser said:\n" + input.userMessage + "\n\nCharacter replied:\n" + input.assistantReply,
      );
      const start = raw.indexOf("[");
      const end = raw.lastIndexOf("]");
      if (start < 0 || end < start) return this.fallback.extract(input);
      const parsed: unknown = JSON.parse(raw.slice(start, end + 1));
      if (!Array.isArray(parsed)) return this.fallback.extract(input);
      return parsed
        .filter((p): p is Record<string, unknown> => typeof p === "object" && p !== null && typeof (p as { content?: unknown }).content === "string")
        .map((p) => sanitizeCandidate({ key: typeof p.key === "string" ? p.key : null, kind: p.kind as MemoryKind, content: String(p.content), importance: Number(p.importance) || 3 }))
        .filter((c): c is MemoryCandidate => c !== null)
        .slice(0, 5);
    } catch {
      return this.fallback.extract(input);
    }
  }
}
