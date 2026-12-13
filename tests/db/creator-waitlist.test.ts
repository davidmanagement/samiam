import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
const USER = "11111111-1111-1111-1111-111111111111";
const ADMIN = "22222222-2222-2222-2222-222222222222";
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

const creatorInsert = (extra = "") =>
  "insert into public.creator_applications (name, email, platform, handle, audience_size, category, why, age_confirmed, likeness_authorized, contact_ok) values ('TEST Creator', 'test@example.com', 'YouTube', '@test', 'Under 1,000', 'Education', 'TEST application'" + extra + ")";

describe("migration 0012 (creator waitlist and brand interest)", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(readFileSync(path.join(__dirname, "auth-stub.sql"), "utf8"));
    await db.exec("do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;");
    for (const f of readdirSync(path.join(root, "database/migrations")).sort()) await db.exec(migration(f));
    await db.exec(migration("0012_creator_waitlist.sql")); // safe to run again
    await db.query("insert into auth.users (id, email) values ($1, 'user@example.com'), ($2, 'admin@example.com')", [USER, ADMIN]);
    await db.query("insert into public.admin_roles (user_id, role) values ($1, 'admin')", [ADMIN]);
  }, 60000);

  it("lets anon and signed-in users insert, with status 'new'", async () => {
    await asRole("anon", null, async () => {
      await db.query(creatorInsert(", true, true, true"));
      await db.query("insert into public.brand_interest (company, contact_name, email, use_case) values ('TEST Co', 'TEST Person', 'brand@example.com', 'TEST use case')");
    });
    await asRole("authenticated", USER, () => db.query(creatorInsert(", true, true, true")));
    const rows = await db.query<{ status: string }>("select status from public.creator_applications");
    expect(rows.rows.map((r) => r.status)).toEqual(["new", "new"]);
  });

  it("refuses inserts without the consent boxes, bad emails, and over-long text", async () => {
    await asRole("anon", null, async () => {
      await expect(db.query(creatorInsert(", true, false, true"))).rejects.toThrow();
      await expect(db.query(creatorInsert(""))).rejects.toThrow();
      await expect(db.query(creatorInsert(", true, true, true").replace("test@example.com", "not-an-email"))).rejects.toThrow();
      await expect(db.query(creatorInsert(", true, true, true").replace("TEST application", "x".repeat(2001)))).rejects.toThrow();
      await expect(db.query("insert into public.brand_interest (company, contact_name, email, use_case) values ('A', 'B', 'nope', 'C')")).rejects.toThrow();
    });
  });

  it("does not let anon or ordinary users read, change or delete submissions; admins can read", async () => {
    await asRole("anon", null, async () => {
      await expect(db.query("select * from public.creator_applications")).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from public.brand_interest")).rejects.toThrow(/permission denied/);
    });
    await asRole("authenticated", USER, async () => {
      expect((await db.query("select * from public.creator_applications")).rows).toEqual([]);
      expect((await db.query("select * from public.brand_interest")).rows).toEqual([]);
      await expect(db.query("update public.creator_applications set status = 'loi'")).rejects.toThrow(/permission denied/);
      await expect(db.query("delete from public.brand_interest")).rejects.toThrow(/permission denied/);
    });
    await asRole("authenticated", ADMIN, async () => {
      expect((await db.query("select * from public.creator_applications")).rows.length).toBe(2);
      expect((await db.query("select * from public.brand_interest")).rows.length).toBe(1);
    });
  });

  it("has RLS enabled and stores no likeness, voice, photo or payment columns", async () => {
    const rls = await db.query<{ relname: string; relrowsecurity: boolean }>(
      "select relname, relrowsecurity from pg_class where relname in ('creator_applications', 'brand_interest') order by relname",
    );
    expect(rls.rows.every((r) => r.relrowsecurity)).toBe(true);
    const cols = await db.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name in ('creator_applications', 'brand_interest')",
    );
    expect(cols.rows.some((c) => /photo|voice|image|payment|card|likeness_file|id_document/i.test(c.column_name))).toBe(false);
  });
});
