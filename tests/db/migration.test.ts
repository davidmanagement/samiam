import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
const stub = readFileSync(path.join(__dirname, "auth-stub.sql"), "utf8");
const migration = readFileSync(path.join(root, "database/migrations/0001_initial_schema.sql"), "utf8");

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

describe("database migration 0001", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(stub);
    await db.exec(migration);
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3), ($4, $5, $6)", [
      ALICE, "alice@example.com", { display_name: "Alice", age_confirmed: "true" },
      BOB, "bob@example.com", {},
    ]);
  }, 60000);

  it("creates a profile and zero credit balance for each new auth user", async () => {
    const profiles = await db.query<{ id: string; display_name: string; age_ok: boolean }>(
      "select id, display_name, age_confirmed_at is not null as age_ok from public.profiles order by display_name",
    );
    expect(profiles.rows).toEqual([
      { id: ALICE, display_name: "Alice", age_ok: true },
      { id: BOB, display_name: "bob", age_ok: false },
    ]);
    const balances = await db.query<{ n: number }>("select count(*)::int as n from public.credit_balances where balance = 0");
    expect(balances.rows[0].n).toBe(2);
  });

  it("isolates characters between users with row-level security", async () => {
    await as(ALICE, () => db.query("insert into public.characters (owner_id, name) values ($1, 'Mara')", [ALICE]));
    const aliceSees = await as(ALICE, () => db.query("select name from public.characters"));
    const bobSees = await as(BOB, () => db.query("select name from public.characters"));
    expect(aliceSees.rows).toHaveLength(1);
    expect(bobSees.rows).toHaveLength(0);
  });

  it("prevents creating characters on behalf of another user", async () => {
    await expect(
      as(BOB, () => db.query("insert into public.characters (owner_id, name) values ($1, 'Fake')", [ALICE])),
    ).rejects.toThrow(/row-level security/);
  });

  it("enforces the AI label and likeness consent", async () => {
    await expect(
      db.query("insert into public.characters (owner_id, name, is_ai_labeled) values ($1, 'X', false)", [ALICE]),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.query("insert into public.characters (owner_id, name, based_on_real_person) values ($1, 'Y', true)", [ALICE]),
    ).rejects.toThrow(/likeness_requires_consent/);
  });

  it("does not let users change their own credit balance", async () => {
    await as(ALICE, () => db.query("update public.credit_balances set balance = 1000000 where user_id = $1", [ALICE]));
    const res = await db.query<{ balance: string }>("select balance::text from public.credit_balances where user_id = $1", [ALICE]);
    expect(res.rows[0].balance).toBe("0");
  });

  it("does not let creators self-approve a marketplace listing", async () => {
    const c = await as(ALICE, () => db.query<{ id: string }>("select id from public.characters limit 1"));
    await expect(
      as(ALICE, () =>
        db.query("insert into public.published_characters (character_id, creator_id, slug, status) values ($1, $2, 'mara', 'published')", [c.rows[0].id, ALICE]),
      ),
    ).rejects.toThrow(/row-level security/);
    await as(ALICE, () =>
      db.query("insert into public.published_characters (character_id, creator_id, slug) values ($1, $2, 'mara')", [c.rows[0].id, ALICE]),
    );
    const bobSees = await as(BOB, () => db.query("select id from public.published_characters"));
    expect(bobSees.rows).toHaveLength(0);
  });
});
