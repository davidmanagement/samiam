"use server";

import type { ValidationIssue } from "@samiam/character-engine";
import { redirect } from "next/navigation";
import { getBackend } from "@/lib/server/backend";
import { saveCharacter } from "@/lib/server/characters";
import { requireContext } from "@/lib/server/session";

export type SaveActionResult = { error: string; issues?: ValidationIssue[] };

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Creates (id = null) or updates a character. Redirects to the character page on success. */
export async function saveCharacterAction(id: string | null, raw: unknown): Promise<SaveActionResult> {
  const ctx = await requireContext();
  if (id !== null && !ID_RE.test(id)) return { error: "That character no longer exists." };
  const result = await saveCharacter(ctx, id, raw);
  if (!result.ok) return { error: result.error, issues: result.issues };
  redirect("/characters/" + result.character.id);
}

export async function deleteCharacterAction(fd: FormData): Promise<void> {
  const ctx = await requireContext();
  const id = String(fd.get("id") ?? "");
  if (ID_RE.test(id)) await getBackend().data.deleteCharacter(ctx, id);
  redirect("/dashboard?deleted=1");
}
