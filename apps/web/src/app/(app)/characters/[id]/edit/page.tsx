import { toCharacterInput } from "@samiam/character-engine";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CharacterWizard } from "@/components/wizard/wizard";
import { getBackend } from "@/lib/server/backend";
import { requireContext } from "@/lib/server/session";

export const metadata: Metadata = { title: "Edit character" };

export default async function EditCharacterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireContext();
  const character = await getBackend().data.getCharacter(ctx, id);
  if (!character) notFound();
  return <CharacterWizard mode="edit" characterId={character.id} initial={toCharacterInput(character)} />;
}
