import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";
let db: PGlite;

async function asRole<T>(role: "authenticated" | "anon" | "service_role", userId: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec("set role " + role + "; select set_config('request.jwt.claim.sub', '" + (userId ?? "") + "', false);");
  try {
    return await fn();
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}
const as = <T>(userId: string, fn: () => Promise<T>) => asRole("authenticated", userId, fn);

/** Tables that are deliberately never readable by app users (service role only). */
const SERVICE_ONLY = new Set(["rate_limits", "pass_redemptions"]);

describe("security: row-level security audit and migration 0008", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(readFileSync(path.join(__dirname, "auth-stub.sql"), "utf8"));
    await db.exec("do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;");
    for (const f of readdirSync(path.join(root, "database/migrations")).sort()) {
      await db.exec(readFileSync(path.join(root, "database/migrations", f), "utf8"));
    }
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'alice@example.com', '{}'), ($2, 'bob@example.com', '{}')", [ALICE, BOB]);
    // Alice owns data in several tables.
    await as(ALICE, async () => {
      await db.query("insert into public.characters (owner_id, name) values ($1, 'Mara')", [ALICE]);
      await db.query("insert into public.creator_profiles (user_id, handle, payout_account_ref) values ($1, 'alice_c', 'acct_secret')", [ALICE]);
    });
    const ch = await db.query<{ id: string }>("select id from public.characters where owner_id = $1", [ALICE]);
    await as(ALICE, async () => {
      const conv = await db.query<{ id: string }>("insert into public.conversations (user_id, character_id) values ($1, $2) returning id", [ALICE, ch.rows[0].id]);
      await db.query("insert into public.messages (conversation_id, role, content) values ($1, 'user', 'private words')", [conv.rows[0].id]);
    });
  }, 60000);

  it("has row-level security switched on for every table in the public schema", async () => {
    const res = await db.query<{ relname: string }>(
      "select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity",
    );
    expect(res.rows.map((r) => r.relname)).toEqual([]);
  });

  it("never lets another signed-in user see Alice's rows in any table", async () => {
    const tables = await db.query<{ relname: string }>(
      "select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' order by 1",
    );
    // Alice can see her own rows in the tables she filled in.
    for (const t of ["characters", "conversations", "messages", "creator_profiles"]) {
      const mine = await as(ALICE, () => db.query<{ n: number }>("select count(*)::int as n from public." + t));
      expect(mine.rows[0].n, t).toBeGreaterThan(0);
    }
    for (const { relname } of tables.rows) {
      if (SERVICE_ONLY.has(relname)) {
        await expect(as(BOB, () => db.query("select 1 from public." + relname + " limit 1"))).rejects.toThrow(/permission denied/);
        continue;
      }
      const seen = await as(BOB, () => db.query("select * from public." + relname));
      // Bob owns nothing, so every table must be empty for him (his own profile/credit rows excepted).
      const ownRows = seen.rows.filter((r) => (r as Record<string, unknown>).id !== BOB && (r as Record<string, unknown>).user_id !== BOB);
      expect(ownRows, relname).toEqual([]);
    }
  });

  it("hides creator payout details from other users (fixed in 0008)", async () => {
    const bobSees = await as(BOB, () => db.query("select payout_account_ref from public.creator_profiles"));
    expect(bobSees.rows).toHaveLength(0);
    const aliceSees = await as(ALICE, () => db.query<{ payout_account_ref: string }>("select payout_account_ref from public.creator_profiles"));
    expect(aliceSees.rows[0].payout_account_ref).toBe("acct_secret");
  });

  it("gives the logged-out role no access to any table or function", async () => {
    for (const t of ["characters", "profiles", "messages", "creator_profiles", "subscriptions", "rate_limits"]) {
      await expect(asRole("anon", null, () => db.query("select * from public." + t)), t).rejects.toThrow(/permission denied/);
    }
    await expect(asRole("anon", null, () => db.query("select public.delete_my_account()"))).rejects.toThrow(/permission denied/);
    await expect(asRole("anon", null, () => db.query("select public.rate_limit_hit('k', 1, 60)"))).rejects.toThrow(/permission denied/);
  });

  it("rate_limit_hit counts hits per key and only the service role may call it", async () => {
    const hit = (key: string, limit: number) =>
      asRole("service_role", null, async () => (await db.query<{ r: boolean }>("select public.rate_limit_hit($1, $2, 60) as r", [key, limit])).rows[0].r);
    expect([await hit("a", 3), await hit("a", 3), await hit("a", 3), await hit("a", 3)]).toEqual([true, true, true, false]);
    expect(await hit("b", 3)).toBe(true);
    await expect(as(ALICE, () => db.query("select public.rate_limit_hit('x', 1, 60)"))).rejects.toThrow(/permission denied/);
    await expect(as(ALICE, () => db.query("select * from public.rate_limits"))).rejects.toThrow(/permission denied/);
  });

  it("resets a rate-limit window once it has expired", async () => {
    const hit = () => asRole("service_role", null, async () => (await db.query<{ r: boolean }>("select public.rate_limit_hit('w', 1, 60) as r")).rows[0].r);
    expect([await hit(), await hit()]).toEqual([true, false]);
    await db.query("update public.rate_limits set window_start = now() - interval '2 minutes' where key = 'w'");
    expect(await hit()).toBe(true);
  });

  it("lets a user delete their own account and everything it owns, and nobody else's", async () => {
    await as(BOB, () => db.query("insert into public.characters (owner_id, name) values ($1, 'Bobby')", [BOB]));
    await as(ALICE, () => db.query("select public.delete_my_account()"));
    const gone = await db.query<{ n: number }>(
      "select (select count(*) from auth.users where id = $1)::int + (select count(*) from public.characters where owner_id = $1)::int + (select count(*) from public.conversations where user_id = $1)::int + (select count(*) from public.profiles where id = $1)::int as n",
      [ALICE],
    );
    expect(gone.rows[0].n).toBe(0);
    const msgs = await db.query<{ n: number }>("select count(*)::int as n from public.messages");
    expect(msgs.rows[0].n).toBe(0);
    const bobKept = await as(BOB, () => db.query("select name from public.characters"));
    expect(bobKept.rows).toHaveLength(1);
    expect((await db.query("select 1 from auth.users where id = $1", [BOB])).rows).toHaveLength(1);
  });
});
