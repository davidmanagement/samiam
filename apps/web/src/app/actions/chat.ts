"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getBackend } from "@/lib/server/backend";
import { requireContext } from "@/lib/server/session";
import type { FormState } from "./auth";

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (fd: FormData, name: string) => {
  const v = String(fd.get(name) ?? "");
  return ID_RE.test(v) ? v : null;
};

export async function startConversationAction(fd: FormData): Promise<void> {
  const ctx = await requireContext();
  const characterId = id(fd, "characterId");
  if (!characterId) redirect("/dashboard");
  const result = await getBackend().data.createConversation(ctx, characterId);
  if (!result.ok) redirect("/characters/" + characterId);
  redirect("/chat/" + result.value.id);
}

export async function deleteConversationAction(fd: FormData): Promise<void> {
  const ctx = await requireContext();
  const conversationId = id(fd, "id");
  if (conversationId) await getBackend().data.deleteConversation(ctx, conversationId);
  redirect("/chat?deleted=1");
}

export async function deleteMemoryAction(fd: FormData): Promise<void> {
  const ctx = await requireContext();
  const memoryId = id(fd, "id");
  const characterId = id(fd, "characterId");
  if (memoryId) await getBackend().data.deleteMemory(ctx, memoryId);
  if (characterId) revalidatePath("/characters/" + characterId + "/memories");
}

export async function clearMemoriesAction(fd: FormData): Promise<void> {
  const ctx = await requireContext();
  const characterId = id(fd, "characterId");
  if (!characterId) return;
  await getBackend().data.clearMemories(ctx, characterId);
  revalidatePath("/characters/" + characterId + "/memories");
}

export async function updateMessageCapAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireContext();
  const raw = String(fd.get("dailyMessageCap") ?? "").trim();
  const value = raw === "" ? null : Number(raw);
  if (value !== null && !Number.isFinite(value)) return { error: "Enter a number, or leave it empty to use the default." };
  const result = await getBackend().data.updateProfile(ctx, { dailyMessageCap: value });
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { message: "Saved." };
}
