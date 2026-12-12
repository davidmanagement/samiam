import { normalizeCharacterInput, validateCharacterInput, type ValidationIssue } from "@samiam/character-engine";
import type { Character } from "@samiam/shared";
import { getBackend, type AuthedContext } from "./backend";
import type { Backend } from "./backend/types";

export type SaveCharacterResult = { ok: true; character: Character } | { ok: false; error: string; issues?: ValidationIssue[] };

/**
 * Validates untrusted wizard input (shape, catalogs, content safety, fictional confirmation)
 * and then saves it. This is the only path by which characters reach a data adapter.
 */
export async function saveCharacter(ctx: AuthedContext, id: string | null, raw: unknown, backend: Backend = getBackend()): Promise<SaveCharacterResult> {
  const validation = validateCharacterInput(normalizeCharacterInput(raw));
  if (!validation.ok) {
    return { ok: false, error: validation.issues[0].message, issues: validation.issues };
  }
  const data = backend.data;
  const result = id ? await data.updateCharacter(ctx, id, validation.value) : await data.createCharacter(ctx, validation.value);
  return result.ok ? { ok: true, character: result.value } : { ok: false, error: result.error };
}
