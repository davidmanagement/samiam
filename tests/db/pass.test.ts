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
const plan = async (uid: string) => (await asRole("authenticated", uid, () => db.query<{ p: string }>("select public.current_plan() as p"))).rows[0].p;
const claim = async (uid: string, hash: string, expires: string) =>
  (await asRole("service_role", null, () => db.query<{ r: string }>("select public.claim_founder_pass($1, $2, 'KEY-' || $2, $3::timestamptz) as r", [uid, hash, expires]))).rows[0].r;

const FUTURE = new Date(Date.now() + 300 * 86400000).toISOString();
const PAST = new Date(Date.now() - 86400000).toISOString();

describe("database migration 0009 (Founding Member Pass)", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(readFileSync(path.join(__dirname, "auth-stub.sql"), "utf8"));
    await db.exec("do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;");
    for (const f of readdirSync(path.join(root, "database/migrations")).sort()) {
      await db.exec(readFileSync(path.join(root, "database/migrations", f), "utf8"));
    }
    // Running 0009 again must be harmless.
    await db.exec(readFileSync(path.join(root, "database/migrations/0009_founder_pass.sql"), "utf8"));
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'alice@example.com', '{}'), ($2, 'bob@example.com', '{}')", [ALICE, BOB]);
  }, 60000);

  it("grants Plus once, to one account, and rejects a second key for the same account while it lives", async () => {
    expect(await plan(ALICE)).toBe("free");
    expect(await claim(ALICE, "hash-a", FUTURE)).toBe("ok");
    expect(await plan(ALICE)).toBe("plus");
    expect(await claim(ALICE, "hash-a", FUTURE)).toBe("already-yours");
    expect(await claim(BOB, "hash-a", FUTURE)).toBe("taken");
    expect(await plan(BOB)).toBe("free");
    expect(await claim(ALICE, "hash-a2", FUTURE)).toBe("has-active");
  });

  it("stops counting a pass after its end date (and Stripe rows are unaffected)", async () => {
    expect(await claim(BOB, "hash-b", PAST)).toBe("ok");
    expect(await plan(BOB)).toBe("free");
    await db.query(
      "insert into public.subscriptions (user_id, plan, status, provider, provider_ref, current_period_end) values ($1, 'pro', 'active', 'stripe', 'sub_x', now() - interval '1 day')",
      [BOB],
    );
    expect(await plan(BOB)).toBe("pro");
  });

  it("ends a pass immediately when revoked, and refuses to re-claim it", async () => {
    const carol = "33333333-3333-3333-3333-333333333333";
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'carol@example.com', '{}')", [carol]);
    expect(await claim(carol, "hash-c", FUTURE)).toBe("ok");
    expect(await plan(carol)).toBe("plus");
    await asRole("service_role", null, () => db.query("select public.revoke_founder_pass('hash-c')"));
    expect(await plan(carol)).toBe("free");
    expect(await claim(carol, "hash-c", FUTURE)).toBe("revoked");
  });

  it("keeps keys and the claim function away from app users", async () => {
    await expect(asRole("authenticated", ALICE, () => db.query("select * from public.pass_redemptions"))).rejects.toThrow();
    await expect(asRole("anon", null, () => db.query("select * from public.pass_redemptions"))).rejects.toThrow();
    await expect(asRole("authenticated", ALICE, () => db.query("select public.claim_founder_pass($1, 'h', 'k', now())", [ALICE]))).rejects.toThrow();
    await expect(asRole("authenticated", ALICE, () => db.query("select public.revoke_founder_pass('hash-a')"))).rejects.toThrow();
    // A user can't give themselves a pass by writing subscriptions either.
    await expect(
      asRole("authenticated", ALICE, () => db.query("insert into public.subscriptions (user_id, plan, status, provider) values ($1, 'plus', 'active', 'gumroad')", [ALICE])),
    ).rejects.toThrow();
  });

  it("deletes the pass with the account", async () => {
    await db.query("delete from auth.users where id = $1", [ALICE]);
    const left = await db.query("select 1 from public.pass_redemptions where user_id = $1", [ALICE]);
    expect(left.rows.length).toBe(0);
  });
});
