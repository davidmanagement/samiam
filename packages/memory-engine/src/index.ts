export type MemoryKind = "fact" | "preference" | "event" | "summary";

export interface MemoryRecord {
  id: string;
  userId: string;
  characterId: string;
  kind: MemoryKind;
  content: string;
  /** 1 (trivial) to 5 (essential) */
  importance: number;
  createdAt: string;
}

export type NewMemory = Omit<MemoryRecord, "id" | "createdAt">;

export interface RecallQuery {
  userId: string;
  characterId: string;
  query?: string;
  limit?: number;
}

/** Storage-agnostic memory interface. Postgres (+ pgvector later) and in-memory implementations plug in here. */
export interface MemoryStore {
  readonly id: string;
  add(memory: NewMemory): Promise<MemoryRecord>;
  recall(query: RecallQuery): Promise<MemoryRecord[]>;
  /** Privacy: users can always delete what a character remembers about them. */
  forget(memoryId: string, userId: string): Promise<boolean>;
  forgetAll(userId: string, characterId?: string): Promise<number>;
}

const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));

export class InMemoryMemoryStore implements MemoryStore {
  readonly id = "in-memory";
  private records: MemoryRecord[] = [];

  async add(memory: NewMemory): Promise<MemoryRecord> {
    const importance = Math.min(5, Math.max(1, Math.round(memory.importance)));
    const record: MemoryRecord = { ...memory, importance, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    this.records.push(record);
    return record;
  }

  async recall(q: RecallQuery): Promise<MemoryRecord[]> {
    const terms = q.query ? words(q.query) : new Set<string>();
    const scored = this.records
      .filter((r) => r.userId === q.userId && r.characterId === q.characterId)
      .map((r, index) => {
        let overlap = 0;
        for (const w of words(r.content)) if (terms.has(w)) overlap++;
        return { r, score: overlap * 10 + r.importance, index };
      })
      .sort((a, b) => b.score - a.score || b.index - a.index);
    return scored.slice(0, q.limit ?? 10).map((s) => s.r);
  }

  async forget(memoryId: string, userId: string): Promise<boolean> {
    const before = this.records.length;
    this.records = this.records.filter((r) => !(r.id === memoryId && r.userId === userId));
    return this.records.length < before;
  }

  async forgetAll(userId: string, characterId?: string): Promise<number> {
    const before = this.records.length;
    this.records = this.records.filter((r) => !(r.userId === userId && (!characterId || r.characterId === characterId)));
    return before - this.records.length;
  }
}

export * from "./extract";
export * from "./context";
