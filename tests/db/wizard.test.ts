import { PGlite } from "@electric-sql/pglite";
import { defaultCharacterInput, toCharacterInput } from "@samiam/character-engine";
import { MAX_CHARACTERS_PER_USER, type CharacterInput } from "@samiam/shared";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { characterFromRow, summaryFromRow, toSavePayload, type CharacterRow } from "../../apps/web/src/lib/server/backend/mapping";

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

const input = (name: string): CharacterInput => ({
  ...defaultCharacterInput(),
  name,
  tagline: "Retired lighthouse keeper",
  appearance: { presetId: "horizon", paletteId: "sunset", backdrop: "dark" },
  voice: { presetId: "steady-mentor" },
  personality: { presetId: null, sliders: { warmth: 80, humor: 20, curiosity: 50, creativity: 50, directness: 50, energy: 50 } },
  background: "Kept the light at Gull Point for thirty years.",
  behavior: { tone: "poetic", formality: "formal", boundaries: "No medical advice.", avoidTopics: ["Politics", "Religion"] },
  fictionalConfirmed: true,
});

const save = (userId: string, id: string | null, i: CharacterInput) =>
  as(userId, () => db.query<{ save_character: string }>("select public.save_character($1, $2::jsonb)", [id, JSON.stringify(toSavePayload(i))]));

/** Reads a character back in the same nested shape PostgREST returns for the Supabase adapter's select. */
async function readNested(userId: string, id: string): Promise<CharacterRow> {
  const r = await as(userId, () =>
    db.query<{ doc: CharacterRow }>(
      `select to_jsonb(c) || jsonb_build_object(
         'character_personalities', (select to_jsonb(p) from public.character_personalities p where p.character_id = c.id),
         'character_appearances', (select to_jsonb(a) from public.character_appearances a where a.character_id = c.id),
         'voice_configs', (select to_jsonb(v) from public.voice_configs v where v.character_id = c.id)
       ) as doc from public.characters c where c.id = $1`,
      [id],
    ),
  );
  return r.rows[0].doc;
}

describe("database migration 0002 (character wizard)", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(read("tests/db/auth-stub.sql"));
    await db.exec(read("database/migrations/0001_initial_schema.sql"));
    await db.exec(read("database/migrations/0002_character_wizard.sql"));
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'alice@example.com', '{}'), ($2, 'bob@example.com', '{}')", [ALICE, BOB]);
  }, 60000);

  it("saves a full character in one call and round-trips it exactly through the adapter mapping", async () => {
    const res = await save(ALICE, null, input("Mara Quill"));
    const id = res.rows[0].save_character;
    expect(id).toMatch(/^[0-9a-f-]{36}$/);

    const row = await readNested(ALICE, id);
    expect(row.name).toBe("Mara Quill");
    const character = characterFromRow(row);
    expect(character.visibility).toBe("private");
    expect(toCharacterInput(character)).toEqual(input("Mara Quill"));
    expect(summaryFromRow(row).appearance).toEqual({ presetId: "horizon", paletteId: "sunset", backdrop: "dark" });

    const stored = await db.query<{ is_ai_labeled: boolean; based_on_real_person: boolean; traits: string[]; provider: string; is_cloned: boolean; avatar_provider: string }>(
      `select c.is_ai_labeled, c.based_on_real_person, p.traits, v.provider, v.is_cloned, a.avatar_provider
         from public.characters c join public.character_personalities p on p.character_id = c.id
         join public.voice_configs v on v.character_id = c.id join public.character_appearances a on a.character_id = c.id where c.id = $1`,
      [id],
    );
    expect(stored.rows[0]).toEqual({ is_ai_labeled: true, based_on_real_person: false, traits: ["Warm", "Serious"], provider: "browser", is_cloned: false, avatar_provider: "preset" });
  });

  it("updates in place without duplicating child rows", async () => {
    const id = (await save(ALICE, null, input("Orin Ash"))).rows[0].save_character;
    await save(ALICE, id, { ...input("Orin A."), voice: { presetId: "bold-narrator" }, behavior: { ...input("x").behavior, avoidTopics: [] } });
    const row = await readNested(ALICE, id);
    const c = characterFromRow(row);
    expect(c.name).toBe("Orin A.");
    expect(c.voice.presetId).toBe("bold-narrator");
    expect(c.behavior.avoidTopics).toEqual([]);
    const counts = await db.query<{ p: number; v: number; a: number }>(
      `select (select count(*)::int from public.character_personalities where character_id = $1) p,
              (select count(*)::int from public.voice_configs where character_id = $1) v,
              (select count(*)::int from public.character_appearances where character_id = $1) a`,
      [id],
    );
    expect(counts.rows[0]).toEqual({ p: 1, v: 1, a: 1 });
  });

  it("does not let one user read, update or delete another user's character", async () => {
    const id = (await save(ALICE, null, input("Private One"))).rows[0].save_character;
    expect((await as(BOB, () => db.query("select id from public.characters where id = $1", [id]))).rows).toHaveLength(0);
    await expect(save(BOB, id, input("Hijacked"))).rejects.toThrow(/character_not_found/);
    const del = await as(BOB, () => db.query("delete from public.characters where id = $1 returning id", [id]));
    expect(del.rows).toHaveLength(0);
    expect(characterFromRow(await readNested(ALICE, id)).name).toBe("Private One");
  });

  it("requires authentication", async () => {
    await expect(db.query("select public.save_character(null, '{}'::jsonb)")).rejects.toThrow(/not_authenticated/);
  });

  it("deleting a character removes its personality, appearance and voice", async () => {
    const id = (await save(ALICE, null, input("To Delete"))).rows[0].save_character;
    const del = await as(ALICE, () => db.query("delete from public.characters where id = $1 returning id", [id]));
    expect(del.rows).toHaveLength(1);
    const left = await db.query<{ n: number }>(
      "select ((select count(*) from public.character_personalities where character_id = $1) + (select count(*) from public.voice_configs where character_id = $1) + (select count(*) from public.character_appearances where character_id = $1))::int as n",
      [id],
    );
    expect(left.rows[0].n).toBe(0);
  });

  it("enforces the per-user character limit", async () => {
    const existing = await as(BOB, () => db.query<{ n: number }>("select count(*)::int as n from public.characters"));
    for (let i = existing.rows[0].n; i < MAX_CHARACTERS_PER_USER; i++) await save(BOB, null, input("B" + i));
    await expect(save(BOB, null, input("One too many"))).rejects.toThrow(/character_limit_reached/);
  });

  it("rejects out-of-range data at the database level", async () => {
    const id = (await save(ALICE, null, input("Check Me"))).rows[0].save_character;
    await expect(
      db.query("update public.character_personalities set formality = 'shouting' where character_id = $1", [id]),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.query("update public.character_personalities set background_story = repeat('x', 2001) where character_id = $1", [id]),
    ).rejects.toThrow(/background_story_length/);
  });

  it("still blocks unlabeled characters and cloned voices without consent", async () => {
    const id = (await save(ALICE, null, input("Guard"))).rows[0].save_character;
    await expect(db.query("update public.characters set is_ai_labeled = false where id = $1", [id])).rejects.toThrow(/check constraint/);
    await expect(db.query("update public.voice_configs set is_cloned = true where character_id = $1", [id])).rejects.toThrow(/cloned_voice_requires_consent/);
  });
});
