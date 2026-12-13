"use server";

import { revalidatePath } from "next/cache";
import { getBackend } from "@/lib/server/backend";
import { passProductId, redeemPass } from "@/lib/server/pass";
import { LIMITS, rateLimited } from "@/lib/server/security/guard";
import { requireContext } from "@/lib/server/session";
import type { FormState } from "./auth";

/** Settings: redeem a Founding Member Pass license key (D-051). */
export async function redeemPassAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireContext();
  const backend = getBackend();
  const productId = passProductId(process.env);
  if (!productId || !backend.passes) return { error: "Pass redemption isn't open yet." };
  const limited = await rateLimited(LIMITS.sensitive(ctx.user.id));
  if (limited) return { error: limited };
  const result = await redeemPass(ctx.user.id, fd.get("licenseKey"), { passes: backend.passes, productId });
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { message: result.message };
}
