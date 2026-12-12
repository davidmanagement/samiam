"use server";

import { revalidatePath } from "next/cache";
import { getBackend } from "@/lib/server/backend";
import { requireContext } from "@/lib/server/session";
import type { FormState } from "./auth";

export async function updateProfileAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireContext();
  const result = await getBackend().data.updateProfile(ctx, { displayName: String(fd.get("displayName") ?? "") });
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { message: "Saved." };
}
