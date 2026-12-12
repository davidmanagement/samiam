import { defaultCharacterInput } from "@samiam/character-engine";
import type { Metadata } from "next";
import { CharacterWizard } from "@/components/wizard/wizard";
import { requireContext } from "@/lib/server/session";

export const metadata: Metadata = { title: "Create a character" };

export default async function NewCharacterPage() {
  await requireContext();
  return <CharacterWizard mode="create" initial={defaultCharacterInput()} />;
}
