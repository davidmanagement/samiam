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

async function as<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await db.exec("set role authenticated; select set_config('request.jwt.claim.sub', '" + userId + "', false);");
  try {
    return await fn();
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}

const plan = async (uid: string) => (await as(uid, () => db.query<{ p: string }>("select public.current_plan() as p"))).rows[0].p;
const mySpend = async (uid: string) => Number((await as(uid, () => db.query<{ s: string }>("select public.my_monthly_ai_spend_usd()::text as s"))).rows[0].s);
const allSpend = async (uid: string) => Number((await as(uid, () => db.query<{ s: string }>("select public.monthly_ai_spend_usd()::text as s"))).rows[0].s);

/** What the webhook does with the service role (RLS bypassed): upsert by (provider, provider_ref). */
const upsert = (uid: string, ref: string, p: string, status: string) =>
  db.query(
    "insert into public.subscriptions (user_id, plan, status, provider, provider_ref, customer_ref, price_id) values ($1, $2, $3::public.subscription_status, 'stripe', $4, 'cus_' || $4, 'price_x') " +
      "on conflict (provider, provider_ref) do update set plan = excluded.plan, status = excluded.status",
    [uid, p, status, ref],
  );

describe("database migration 0007 (plans and billing)", () => {
  let aliceConv: string;
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(read("tests/db/auth-stub.sql"));
    for (const m of ["0001_initial_schema.sql", "0002_character_wizard.sql", "0003_chat_memory_usage.sql", "0004_api_grants.sql", "0005_monthly_budget.sql", "0006_tts_usage.sql", "0007_plans_billing.sql"]) {
      await db.exec(read("database/migrations/" + m));
    }
    // Running 0007 again must be harmless.
    await db.exec(read("database/migrations/0007_plans_billing.sql"));
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'alice@example.com', '{}'), ($2, 'bob@example.com', '{}')", [ALICE, BOB]);
    const input = { ...defaultCharacterInput(), name: "Mara", background: "A lighthouse keeper on a quiet coast.", fictionalConfirmed: true };
    const r = await as(ALICE, () => db.query<{ save_character: string }>("select public.save_character(null, $1::jsonb)", [JSON.stringify(toSavePayload(input))]));
    const c = await as(ALICE, () => db.query<{ id: string }>("insert into public.conversations (user_id, character_id) values ($1, $2) returning id", [ALICE, r.rows[0].save_character]));
    aliceConv = c.rows[0].id;
  }, 60000);

  it("everyone starts on Free", async () => {
    expect(await plan(ALICE)).toBe("free");
    expect(await plan(BOB)).toBe("free");
  });

  it("users cannot give themselves a plan: no insert or update through the API role", async () => {
    const insert = await as(ALICE, () =>
      db.query("insert into public.subscriptions (user_id, plan, status, provider) values ($1, 'pro', 'active', 'stripe')", [ALICE]).then(() => null, (e: Error) => e),
    );
    expect(insert).not.toBeNull();
    await upsert(ALICE, "sub_a", "plus", "active");
    const upd = await as(ALICE, () => db.query("update public.subscriptions set plan = 'pro' where user_id = $1 returning id", [ALICE]).catch(() => ({ rows: [] })));
    expect(upd.rows).toHaveLength(0);
    expect(await plan(ALICE)).toBe("plus");
  });

  it("plan follows the subscription status, upserts by Stripe id, and only the owner sees it", async () => {
    await upsert(ALICE, "sub_a", "pro", "past_due");
    expect(await plan(ALICE)).toBe("pro");
    await upsert(ALICE, "sub_a", "pro", "canceled");
    expect(await plan(ALICE)).toBe("free");
    const rows = await db.query<{ n: number }>("select count(*)::int as n from public.subscriptions where provider_ref = 'sub_a'");
    expect(rows.rows[0].n).toBe(1);
    await upsert(ALICE, "sub_b", "plus", "trialing");
    expect(await plan(ALICE)).toBe("plus");
    expect(await plan(BOB)).toBe("free");
    const seen = await as(BOB, () => db.query("select * from public.subscriptions"));
    expect(seen.rows).toHaveLength(0);
  });

  it("rejects unknown plan names", async () => {
    const e = await upsert(BOB, "sub_bad", "platinum", "active").then(() => null, (x: Error) => x);
    expect(String(e?.message)).toMatch(/subscriptions_plan_check/);
  });

  it("per-user monthly spend counts only the caller's rows; the global total still counts everyone", async () => {
    await as(ALICE, () => db.query("select public.record_chat_usage($1, 'chat'::public.usage_kind, 0, $2::jsonb)", [aliceConv, JSON.stringify({ provider: "openai", model: "gpt-6-luna", input_tokens: 1500, output_tokens: 200 })]));
    // 1500 x 0.10 + 200 x 0.50 = 250 micro-dollars.
    expect(await mySpend(ALICE)).toBeCloseTo(0.00025, 8);
    expect(await mySpend(BOB)).toBe(0);
    expect(await allSpend(BOB)).toBeCloseTo(0.00025, 8);
  });

  it("anonymous callers can't use the functions", async () => {
    await db.exec("set role anon");
    try {
      const e = await db.query("select public.current_plan()").then(() => null, (x: Error) => x);
      expect(e).not.toBeNull();
    } finally {
      await db.exec("reset role");
    }
  });
});
