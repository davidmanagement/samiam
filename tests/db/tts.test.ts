import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf8");
const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";
let db: PGlite;

async function as<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await db.exec("set role authenticated; select set_config('request.jwt.claim.sub', '" + userId + "', false);");
  try {
    return await fn();
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}

const reserve = async (uid: string, chars: number, cap: number) =>
  (await as(uid, () => db.query<{ r: number }>("select public.reserve_tts_chars($1, $2) as r", [chars, cap]))).rows[0].r;

describe("database migration 0006 (TTS daily cap)", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(read("tests/db/auth-stub.sql"));
    for (const m of [
      "0001_initial_schema.sql",
      "0002_character_wizard.sql",
      "0003_chat_memory_usage.sql",
      "0004_api_grants.sql",
      "0005_monthly_budget.sql",
      "0006_tts_usage.sql",
      "0006_tts_usage.sql",
    ]) {
      await db.exec(read("database/migrations/" + m));
    }
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'alice@example.com', '{}'), ($2, 'bob@example.com', '{}')", [ALICE, BOB]);
  }, 60000);

  it("reserves characters up to the daily cap, per user", async () => {
    expect(await reserve(ALICE, 600, 1000)).toBe(600);
    expect(await reserve(ALICE, 500, 1000)).toBe(-1);
    expect(await reserve(ALICE, 400, 1000)).toBe(1000);
    expect(await reserve(ALICE, 1, 1000)).toBe(-1);
    expect(await reserve(BOB, 600, 1000)).toBe(600);
    expect(await reserve(BOB, 400, 1000)).toBe(1000);
  });

  it("records voice rows with zero cost, so they don't count toward the monthly AI budget or message cap", async () => {
    const rows = await db.query<{ kind: string; cost: string; chars: string }>(
      "select kind::text as kind, cost_micros::text as cost, metadata->>'chars' as chars from public.usage_transactions where user_id = $1",
      [ALICE],
    );
    expect(rows.rows).toHaveLength(2);
    for (const r of rows.rows) expect(r).toMatchObject({ kind: "voice", cost: "0" });
    const spend = await as(ALICE, () => db.query<{ s: string }>("select public.monthly_ai_spend_usd()::text as s"));
    expect(Number(spend.rows[0].s)).toBe(0);
  });

  it("validates input and requires sign-in; anon can't execute it", async () => {
    await expect(reserve(ALICE, 0, 1000)).rejects.toThrow(/invalid_chars/);
    await expect(reserve(ALICE, 601, 100000)).rejects.toThrow(/invalid_chars/);
    await expect(reserve(ALICE, 10, -1)).rejects.toThrow(/invalid_cap/);
    await expect(db.query("select public.reserve_tts_chars(10, 1000)")).rejects.toThrow(/not_authenticated/);
    const g = await db.query<{ ok: boolean }>("select has_function_privilege('anon', 'public.reserve_tts_chars(integer, integer)', 'execute') as ok");
    expect(g.rows[0].ok).toBe(false);
  });
});
