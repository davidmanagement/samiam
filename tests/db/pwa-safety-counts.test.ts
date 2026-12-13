import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
const USER = "11111111-1111-1111-1111-111111111111";
const ADMIN = "22222222-2222-2222-2222-222222222222";
const NEWBIE = "33333333-3333-3333-3333-333333333333";
let db: PGlite;

async function asRole<T>(role: "authenticated" | "anon", userId: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec("set role " + role + "; select set_config('request.jwt.claim.sub', '" + (userId ?? "") + "', false);");
  try {
    return await fn();
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}

const migration = (name: string) => readFileSync(path.join(root, "database/migrations", name), "utf8");

async function anonExec(fn: string): Promise<boolean> {
  const r = await db.query<{ ok: boolean }>("select has_function_privilege('anon', $1, 'execute') as ok", [fn]);
  return r.rows[0].ok;
}

describe("migrations 0010 (anon execute) and 0011 (anonymous safety counts)", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(readFileSync(path.join(__dirname, "auth-stub.sql"), "utf8"));
    await db.exec("do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;");
    for (const f of readdirSync(path.join(root, "database/migrations")).sort()) await db.exec(migration(f));
    // Both new migrations are safe to run again.
    await db.exec(migration("0010_revoke_anon_execute.sql"));
    await db.exec(migration("0011_safety_daily_counts.sql"));
    await db.query("insert into auth.users (id, email) values ($1, 'user@example.com'), ($2, 'admin@example.com')", [USER, ADMIN]);
    await db.query("insert into public.admin_roles (user_id, role) values ($1, 'admin')", [ADMIN]);
  }, 60000);

  it("0010: anon can no longer execute handle_new_user, is_admin or set_updated_at", async () => {
    for (const fn of ["public.handle_new_user()", "public.is_admin()", "public.set_updated_at()"]) {
      expect(await anonExec(fn), fn).toBe(false);
    }
  });

  it("0010: signed-in users keep is_admin (RLS policies need it), and triggers still fire", async () => {
    const r = await db.query<{ ok: boolean }>("select has_function_privilege('authenticated', 'public.is_admin()', 'execute') as ok");
    expect(r.rows[0].ok).toBe(true);
    // handle_new_user trigger: a new auth user gets a profile.
    await db.query("insert into auth.users (id, email) values ($1, 'newbie@example.com')", [NEWBIE]);
    expect((await db.query("select 1 from public.profiles where id = $1", [NEWBIE])).rows).toHaveLength(1);
    // set_updated_at trigger: an update by a signed-in user still stamps updated_at.
    await asRole("authenticated", USER, async () => {
      await db.query("insert into public.characters (owner_id, name) values ($1, 'Mara')", [USER]);
      await db.exec("select pg_sleep(0.01)");
      const u = await db.query<{ bumped: boolean }>("update public.characters set name = 'Mara Q' where owner_id = $1 returning updated_at > created_at as bumped", [USER]);
      expect(u.rows[0].bumped).toBe(true);
      // RLS policy calling is_admin() still works for a normal user.
      expect((await db.query("select id from public.profiles")).rows.length).toBeGreaterThan(0);
    });
  });

  it("0011: stores only day, kind and count", async () => {
    const cols = await db.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'safety_daily_counts' order by column_name",
    );
    expect(cols.rows.map((c) => c.column_name)).toEqual(["count", "day", "kind"]);
  });

  it("0011: signed-in users can add to the count but cannot read or write the table; admins can read; anon can do nothing", async () => {
    await asRole("authenticated", USER, async () => {
      await db.query("select public.record_safety_event('crisis_referral')");
      await db.query("select public.record_safety_event('crisis_referral')");
      await db.query("select public.record_safety_event('something_else')");
      expect((await db.query("select * from public.safety_daily_counts")).rows).toEqual([]);
      await expect(db.query("update public.safety_daily_counts set count = 0")).rejects.toThrow(/permission denied/);
    });
    await asRole("authenticated", ADMIN, async () => {
      const rows = await db.query<{ kind: string; count: number }>("select kind, count from public.safety_daily_counts");
      expect(rows.rows).toEqual([{ kind: "crisis_referral", count: 2 }]);
    });
    await asRole("anon", null, async () => {
      await expect(db.query("select public.record_safety_event('crisis_referral')")).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from public.safety_daily_counts")).rejects.toThrow(/permission denied/);
    });
    const rls = await db.query<{ relrowsecurity: boolean }>("select relrowsecurity from pg_class where oid = 'public.safety_daily_counts'::regclass");
    expect(rls.rows[0].relrowsecurity).toBe(true);
  });
});
