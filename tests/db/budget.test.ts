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
let aliceConv: string;
let bobConv: string;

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

async function characterAndConversation(uid: string): Promise<string> {
  const input = { ...defaultCharacterInput(), name: "Mara", background: "A lighthouse keeper on a quiet coast.", fictionalConfirmed: true };
  const r = await as(uid, () => db.query<{ save_character: string }>("select public.save_character(null, $1::jsonb)", [JSON.stringify(toSavePayload(input))]));
  const c = await as(uid, () => db.query<{ id: string }>("insert into public.conversations (user_id, character_id) values ($1, $2) returning id", [uid, r.rows[0].save_character]));
  return c.rows[0].id;
}

const usage = (uid: string, conv: string, cost: number, meta: unknown, kind = "chat") =>
  as(uid, () => db.query("select public.record_chat_usage($1, $2::public.usage_kind, $3, $4::jsonb)", [conv, kind, cost, JSON.stringify(meta)]));

const spend = async (uid: string) => Number((await as(uid, () => db.query<{ s: string }>("select public.monthly_ai_spend_usd()::text as s"))).rows[0].s);

describe("database migrations 0004 (API grants) and 0005 (monthly AI budget)", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(read("tests/db/auth-stub.sql"));
    for (const m of ["0001_initial_schema.sql", "0002_character_wizard.sql", "0003_chat_memory_usage.sql", "0004_api_grants.sql", "0005_monthly_budget.sql"]) {
      await db.exec(read("database/migrations/" + m));
    }
    // Running 0004 and 0005 again must be harmless.
    await db.exec(read("database/migrations/0004_api_grants.sql"));
    await db.exec(read("database/migrations/0005_monthly_budget.sql"));
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'alice@example.com', '{}'), ($2, 'bob@example.com', '{}')", [ALICE, BOB]);
    aliceConv = await characterAndConversation(ALICE);
    bobConv = await characterAndConversation(BOB);
  }, 60000);

  it("0004 grants table access to authenticated while RLS still hides other users' rows", async () => {
    const g = await db.query<{ ok: boolean }>("select has_table_privilege('authenticated', 'public.characters', 'select') as ok");
    expect(g.rows[0].ok).toBe(true);
    const mine = await as(ALICE, () => db.query<{ n: number }>("select count(*)::int as n from public.characters"));
    expect(mine.rows[0].n).toBe(1);
  });

  it("sums this month's AI cost across all users and returns only the aggregate", async () => {
    await usage(ALICE, aliceConv, 3_000_000, { provider: "gemini", model: "gemini-2.5-flash-lite" });
    await usage(BOB, bobConv, 2_000_000, { provider: "gemini", model: "gemini-2.5-flash-lite" }, "memory");
    expect(await spend(ALICE)).toBeCloseTo(5, 6);
    expect(await spend(BOB)).toBeCloseTo(5, 6);
    // RLS still limits direct reads to the caller's own rows.
    const rows = await as(BOB, () => db.query<{ n: number }>("select count(*)::int as n from public.usage_transactions"));
    expect(rows.rows[0].n).toBe(1);
    const cols = await db.query<{ n: number }>("select pronargs::int as n from pg_proc where proname = 'monthly_ai_spend_usd'");
    expect(cols.rows[0].n).toBe(0);
  });

  it("estimates rows without a stored cost from tokens and model prices; free stand-in rows cost nothing", async () => {
    await usage(BOB, bobConv, 0, { provider: "gemini", model: "gemini-2.5-flash-lite", input_tokens: 1500, output_tokens: 200 });
    expect(await spend(ALICE)).toBeCloseTo(5.00023, 6);
    await usage(BOB, bobConv, 0, { provider: "openai", model: "gpt-4o-mini", input_tokens: 1000, output_tokens: 100 });
    expect(await spend(ALICE)).toBeCloseTo(5.00044, 6);
    await usage(BOB, bobConv, 0, { provider: "standin", model: "standin-1", input_tokens: 1500, output_tokens: 200 });
    await usage(BOB, bobConv, 0, { provider: "gemini", model: "gemini-2.5-flash-lite", input_tokens: "oops", output_tokens: null });
    expect(await spend(ALICE)).toBeCloseTo(5.00044, 6);
  });

  it("ignores usage from last month (UTC month rollover)", async () => {
    await db.query("update public.usage_transactions set created_at = (date_trunc('month', now() at time zone 'utc') at time zone 'utc') - interval '1 second'");
    expect(await spend(ALICE)).toBe(0);
    await usage(ALICE, aliceConv, 10_000_000, { provider: "gemini", model: "gemini-2.5-flash-lite" });
    expect(await spend(BOB)).toBeCloseTo(10, 6);
  });

  it("is not callable by anonymous visitors or without a signed-in user", async () => {
    await db.exec("set role anon");
    try {
      await fails(db.query("select public.monthly_ai_spend_usd()"), /permission denied/);
    } finally {
      await db.exec("reset role");
    }
    await db.exec("set role authenticated");
    try {
      await fails(db.query("select public.monthly_ai_spend_usd()"), /not_authenticated/);
    } finally {
      await db.exec("reset role");
    }
  });
});
