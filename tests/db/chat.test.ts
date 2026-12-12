import { PGlite } from "@electric-sql/pglite";
import { defaultCharacterInput } from "@samiam/character-engine";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { toSavePayload } from "../../apps/web/src/lib/server/backend/mapping";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf8");
const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";
let db: PGlite;
let characterId: string;
let conversationId: string;

async function as<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await db.exec("set role authenticated; select set_config('request.jwt.claim.sub', '" + userId + "', false);");
  try {
    return await fn();
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}

const fails = async (p: Promise<unknown>, re: RegExp) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e, "expected failure").not.toBeNull();
  expect(String((e as Error).message)).toMatch(re);
};

const usage = (uid: string, conv: string, kind = "chat", cost = 920, meta: unknown = { provider: "openai", model: "gpt-4.1-mini" }) =>
  as(uid, () => db.query<{ record_chat_usage: string }>("select public.record_chat_usage($1, $2::public.usage_kind, $3, $4::jsonb)", [conv, kind, cost, JSON.stringify(meta)]));

describe("database migration 0003 (chat, memory, usage)", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(read("tests/db/auth-stub.sql"));
    for (const m of ["0001_initial_schema.sql", "0002_character_wizard.sql", "0003_chat_memory_usage.sql"]) await db.exec(read("database/migrations/" + m));
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'alice@example.com', '{}'), ($2, 'bob@example.com', '{}')", [ALICE, BOB]);
    const input = { ...defaultCharacterInput(), name: "Mara", background: "A lighthouse keeper on a quiet coast.", fictionalConfirmed: true };
    const r = await as(ALICE, () => db.query<{ save_character: string }>("select public.save_character(null, $1::jsonb)", [JSON.stringify(toSavePayload(input))]));
    characterId = r.rows[0].save_character;
  }, 60000);

  it("lets the owner create conversations, messages and summaries", async () => {
    const c = await as(ALICE, () => db.query<{ id: string; summarized_count: number }>("insert into public.conversations (user_id, character_id) values ($1, $2) returning id, summarized_count", [ALICE, characterId]));
    conversationId = c.rows[0].id;
    expect(c.rows[0].summarized_count).toBe(0);
    await as(ALICE, () => db.query("insert into public.messages (conversation_id, role, content, input_tokens, output_tokens, cost_micros) values ($1, 'user', 'Hi', null, null, null), ($1, 'assistant', 'Hello!', 40, 3, 21)", [conversationId]));
    await as(ALICE, () => db.query("update public.conversations set summary = 'They said hi.', summarized_count = 2, last_message_at = now() where id = $1", [conversationId]));
    const rows = await as(ALICE, () => db.query<{ n: number }>("select count(*)::int as n from public.messages where conversation_id = $1", [conversationId]));
    expect(rows.rows[0].n).toBe(2);
    await fails(as(ALICE, () => db.query("insert into public.messages (conversation_id, role, content) values ($1, 'user', $2)", [conversationId, "x".repeat(8001)])), /message_content_length/);
    await fails(as(ALICE, () => db.query("update public.conversations set summarized_count = -1 where id = $1", [conversationId])), /check/);
  });

  it("keeps conversations, messages and memories private to their owner", async () => {
    await as(ALICE, () => db.query("insert into public.memory_records (user_id, character_id, conversation_id, kind, key, content, importance) values ($1, $2, $3, 'fact', 'name', 'The user''s name is Alice.', 5)", [ALICE, characterId, conversationId]));
    for (const table of ["conversations", "memory_records"]) {
      const r = await as(BOB, () => db.query<{ n: number }>("select count(*)::int as n from public." + table));
      expect(r.rows[0].n, table).toBe(0);
    }
    const m = await as(BOB, () => db.query<{ n: number }>("select count(*)::int as n from public.messages"));
    expect(m.rows[0].n).toBe(0);
    await fails(as(BOB, () => db.query("insert into public.conversations (user_id, character_id) values ($1, $2)", [BOB, characterId])), /row-level security/);
    await fails(as(BOB, () => db.query("insert into public.messages (conversation_id, role, content) values ($1, 'user', 'sneaky')", [conversationId])), /row-level security/);
    const del = await as(BOB, () => db.query("delete from public.memory_records returning id"));
    expect(del.rows).toHaveLength(0);
  });

  it("allows one memory per key slot and bounds memory size", async () => {
    await fails(as(ALICE, () => db.query("insert into public.memory_records (user_id, character_id, kind, key, content) values ($1, $2, 'fact', 'name', 'The user''s name is Al.')", [ALICE, characterId])), /memory_records_key_idx|duplicate/);
    await as(ALICE, () => db.query("insert into public.memory_records (user_id, character_id, kind, key, content) values ($1, $2, 'preference', null, 'The user likes tea.'), ($1, $2, 'preference', null, 'The user likes rain.')", [ALICE, characterId]));
    await fails(as(ALICE, () => db.query("insert into public.memory_records (user_id, character_id, kind, content) values ($1, $2, 'fact', $3)", [ALICE, characterId, "x".repeat(501)])), /memory_content_length/);
    await fails(as(ALICE, () => db.query("insert into public.memory_records (user_id, character_id, kind, key, content) values ($1, $2, 'fact', 'Bad Key!', 'The user is here.')", [ALICE, characterId])), /check/);
  });

  it("records zero-credit usage only through record_chat_usage for the caller's own conversation", async () => {
    const r = await usage(ALICE, conversationId);
    expect(r.rows[0].record_chat_usage).toMatch(/^[0-9a-f-]{36}$/);
    await usage(ALICE, conversationId, "memory", 100);
    const rows = await as(ALICE, () => db.query<{ kind: string; credits_delta: string; cost_micros: string; metadata: { model: string } }>("select kind, credits_delta::text, cost_micros::text, metadata from public.usage_transactions order by created_at"));
    expect(rows.rows.map((x) => [x.kind, x.credits_delta, x.cost_micros])).toEqual([["chat", "0", "920"], ["memory", "0", "100"]]);
    expect(rows.rows[0].metadata.model).toBe("gpt-4.1-mini");
    const today = await as(ALICE, () => db.query<{ n: number }>("select count(*)::int as n from public.usage_transactions where user_id = $1 and kind = 'chat' and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'", [ALICE]));
    expect(today.rows[0].n).toBe(1);

    await fails(usage(BOB, conversationId), /conversation_not_found/);
    await fails(usage(ALICE, conversationId, "credit_grant"), /invalid_kind/);
    await fails(usage(ALICE, conversationId, "chat", -5), /invalid_cost/);
    await fails(usage(ALICE, conversationId, "chat", 1, "x".repeat(10)), /invalid_metadata/);
    await fails(as(ALICE, () => db.query("insert into public.usage_transactions (user_id, kind, credits_delta) values ($1, 'credit_grant', 1000000)", [ALICE])), /row-level security|permission/);
    const bob = await as(BOB, () => db.query<{ n: number }>("select count(*)::int as n from public.usage_transactions"));
    expect(bob.rows[0].n).toBe(0);
    await fails(db.query("select public.record_chat_usage($1, 'chat', 1, '{}'::jsonb)", [conversationId]), /not_authenticated/);
  });

  it("stores a personal daily message cap within bounds", async () => {
    await as(ALICE, () => db.query("update public.profiles set daily_message_cap = 5 where id = $1", [ALICE]));
    const r = await as(ALICE, () => db.query<{ daily_message_cap: number }>("select daily_message_cap from public.profiles where id = $1", [ALICE]));
    expect(r.rows[0].daily_message_cap).toBe(5);
    await fails(as(ALICE, () => db.query("update public.profiles set daily_message_cap = 0 where id = $1", [ALICE])), /check/);
    await fails(as(ALICE, () => db.query("update public.profiles set daily_message_cap = 1001 where id = $1", [ALICE])), /check/);
    const bob = await as(BOB, () => db.query("update public.profiles set daily_message_cap = 999 where id = $1 returning id", [ALICE]));
    expect(bob.rows).toHaveLength(0);
  });

  it("cascades chat data when a character is deleted", async () => {
    await as(ALICE, () => db.query("delete from public.characters where id = $1", [characterId]));
    for (const table of ["conversations", "messages", "memory_records"]) {
      const r = await db.query<{ n: number }>("select count(*)::int as n from public." + table);
      expect(r.rows[0].n, table).toBe(0);
    }
    const u = await db.query<{ n: number; c: number }>("select count(*)::int as n, count(conversation_id)::int as c from public.usage_transactions");
    expect(u.rows[0]).toEqual({ n: 2, c: 0 });
  });
});
