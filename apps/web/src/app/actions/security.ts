"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getBackend } from "@/lib/server/backend";
import { LIMITS, rateLimited } from "@/lib/server/security/guard";
import { checkNewPassword } from "@/lib/server/security/password-check";
import { clearTokens, requireContext, writeTokens } from "@/lib/server/session";
import type { FormState } from "./auth";

const field = (fd: FormData, name: string) => String(fd.get(name) ?? "");
const WRONG_PASSWORD = "That password isn't right.";

/** Re-authentication gate for sensitive actions: rate limited, then the current password must be re-entered. */
async function reauthenticate(ctx: Awaited<ReturnType<typeof requireContext>>, password: string): Promise<string | null> {
  const limited = await rateLimited(LIMITS.sensitive(ctx.user.id));
  if (limited) return limited;
  return (await getBackend().auth.verifyPassword(ctx.user.email, password)) ? null : WRONG_PASSWORD;
}

export async function changePasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireContext();
  const authError = await reauthenticate(ctx, field(fd, "current"));
  if (authError) return { error: authError };
  const next = field(fd, "password");
  if (next !== field(fd, "confirm")) return { error: "The two new passwords don't match." };
  if (next === field(fd, "current")) return { error: "Your new password must be different from the old one." };
  const pwError = await checkNewPassword(next, { email: ctx.user.email, displayName: ctx.user.displayName });
  if (pwError) return { error: pwError };
  const backend = getBackend();
  const changed = await backend.auth.changePassword(ctx.tokens, next);
  if (!changed.ok) return { error: changed.error };
  // A new password should end every other login, in case the old one was the problem.
  await backend.auth.signOut(ctx.tokens, "others");
  return { message: "Password changed. Every other device has been signed out." };
}

export async function signOutEverywhereAction(): Promise<void> {
  const ctx = await requireContext();
  await getBackend().auth.signOut(ctx.tokens, "global");
  await clearTokens();
  redirect("/login");
}

export async function startMfaEnrollAction(): Promise<FormState> {
  const ctx = await requireContext();
  const limited = await rateLimited(LIMITS.sensitive(ctx.user.id));
  if (limited) return { error: limited };
  const result = await getBackend().auth.mfaEnroll(ctx.tokens);
  if (!result.ok) return { error: result.error };
  return { enroll: { factorId: result.value.factorId, secret: result.value.secret, qrCode: result.value.qrCode } };
}

export async function confirmMfaEnrollAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireContext();
  const limited = await rateLimited(LIMITS.sensitive(ctx.user.id));
  if (limited) return { error: limited };
  const factorId = field(fd, "factorId");
  const result = await getBackend().auth.mfaVerify(ctx.tokens, factorId, field(fd, "code"));
  if (!result.ok) return { error: result.error };
  // The code unlocks a stronger session (aal2); swap it in without restarting the session clock.
  await writeTokens(result.value, { keepClock: true });
  revalidatePath("/settings");
  return { message: "Two-step login is on. You'll be asked for a code each time you log in." };
}

export async function disableMfaAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireContext();
  const authError = await reauthenticate(ctx, field(fd, "mfaPassword"));
  if (authError) return { error: authError };
  const backend = getBackend();
  const factors = (await backend.auth.mfaFactors(ctx.tokens)).filter((f) => f.verified);
  for (const f of factors) {
    const result = await backend.auth.mfaUnenroll(ctx.tokens, f.id);
    if (!result.ok) return { error: result.error };
  }
  revalidatePath("/settings");
  return { message: "Two-step login is off." };
}

export async function deleteAccountAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireContext();
  if (field(fd, "deleteConfirm").trim() !== "DELETE") return { error: "Type DELETE (all capitals) to confirm." };
  const authError = await reauthenticate(ctx, field(fd, "deletePassword"));
  if (authError) return { error: authError };
  const backend = getBackend();
  const sub = await backend.data.getSubscription(ctx).catch(() => null);
  if (sub && sub.plan !== "free" && ["active", "trialing", "past_due"].includes(sub.status)) {
    return { error: "You have an active subscription. Cancel it first under Plan and billing > Manage billing, then delete your account." };
  }
  const result = await backend.data.deleteAccount(ctx);
  if (!result.ok) return { error: result.error };
  await backend.auth.signOut(ctx.tokens, "global").catch(() => undefined);
  await clearTokens();
  redirect("/?deleted=1");
}
