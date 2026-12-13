"use server";

import { MINIMUM_AGE, normalizeEmail } from "@samiam/shared";
import { redirect } from "next/navigation";
import { getBackend } from "@/lib/server/backend";
import { checkNewPassword } from "@/lib/server/security/password-check";
import { LIMITS, rateLimited, requestIp } from "@/lib/server/security/guard";
import {
  clearPendingMfa,
  clearRecovery,
  clearTokens,
  readPendingMfa,
  readRecovery,
  readTokens,
  writePendingMfa,
  writeTokens,
} from "@/lib/server/session";
import { SITE_URL } from "@/lib/site";

/** Returned to the form; "values" lets the form keep what the user typed after React resets it. */
export type FormState = {
  error?: string;
  message?: string;
  values?: Record<string, string>;
  /** Shown while setting up an authenticator app. */
  enroll?: { factorId: string; secret: string; qrCode: string | null };
} | undefined;

const field = (fd: FormData, name: string) => String(fd.get(name) ?? "");

const GENERIC_RESET_MESSAGE = "If an account exists for that email, we've sent a link to reset the password. It expires soon, so check your inbox (and spam).";

export async function signUpAction(_prev: FormState, fd: FormData): Promise<FormState> {
  // Kept so a rejected form doesn't make people re-tick the boxes (React clears uncontrolled fields after an action).
  const values = {
    displayName: field(fd, "displayName"),
    email: field(fd, "email"),
    ageConfirmed: fd.get("ageConfirmed") === "on" ? "on" : "",
    termsAccepted: fd.get("termsAccepted") === "on" ? "on" : "",
  };
  if (fd.get("ageConfirmed") !== "on") {
    return { error: "You must be " + MINIMUM_AGE + " or older to use SamIAm.", values };
  }
  if (fd.get("termsAccepted") !== "on") {
    return { error: "Please accept the principles and privacy terms to continue.", values };
  }
  const limited = await rateLimited(LIMITS.signup(await requestIp()));
  if (limited) return { error: limited, values };
  const email = normalizeEmail(field(fd, "email"));
  const password = field(fd, "password");
  const pwError = await checkNewPassword(password, { email, displayName: values.displayName });
  if (pwError) return { error: pwError, values };
  const result = await getBackend().auth.signUp({ email, password, displayName: values.displayName });
  if (!result.ok) return { error: result.error, values };
  if (result.value.status === "confirm-email") {
    return { message: "Check your email to confirm your account, then log in." };
  }
  await writeTokens(result.value.tokens);
  redirect("/dashboard");
}

export async function signInAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = normalizeEmail(field(fd, "email"));
  const limited = await rateLimited(LIMITS.login(await requestIp(), email));
  if (limited) return { error: limited, values: { email } };
  const result = await getBackend().auth.signIn(email, field(fd, "password"));
  if (!result.ok) return { error: "Email or password is incorrect.", values: { email } };
  if (result.value.status === "mfa-required") {
    await writePendingMfa({ accessToken: result.value.tokens.accessToken, refreshToken: result.value.tokens.refreshToken, factorId: result.value.factorId });
    redirect("/login/verify");
  }
  await writeTokens(result.value.tokens);
  redirect("/dashboard");
}

/** Second step of login: the 6-digit code from the authenticator app. */
export async function verifyMfaLoginAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const pending = await readPendingMfa();
  if (!pending) redirect("/login?reason=expired");
  const limited = await rateLimited(LIMITS.mfa(await requestIp(), pending.factorId));
  if (limited) return { error: limited };
  const result = await getBackend().auth.mfaVerify({ accessToken: pending.accessToken, refreshToken: pending.refreshToken }, pending.factorId, field(fd, "code"));
  if (!result.ok) return { error: result.error };
  await clearPendingMfa();
  await writeTokens(result.value);
  redirect("/dashboard");
}

export async function cancelMfaLoginAction(): Promise<void> {
  const pending = await readPendingMfa();
  if (pending) await getBackend().auth.signOut({ accessToken: pending.accessToken, refreshToken: pending.refreshToken }, "local");
  await clearPendingMfa();
  redirect("/login");
}

export async function signOutAction(): Promise<void> {
  const tokens = await readTokens();
  if (tokens) await getBackend().auth.signOut(tokens, "local");
  await clearTokens();
  redirect("/login");
}

export async function requestPasswordResetAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = normalizeEmail(field(fd, "email"));
  const limited = await rateLimited(LIMITS.reset(await requestIp(), email));
  if (limited) return { error: limited, values: { email } };
  // Same answer whether or not the account exists.
  await getBackend().auth.requestPasswordReset(email, SITE_URL + "/reset-password");
  return { message: GENERIC_RESET_MESSAGE };
}

/** Finishes a password reset using the session from the emailed link. Two-step login, if on, still has to be passed. */
export async function resetPasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  let tokens = await readRecovery();
  if (!tokens) redirect("/reset-password");
  const backend = getBackend();
  const limited = await rateLimited(LIMITS.mfa(await requestIp(), tokens.accessToken.slice(-24)));
  if (limited) return { error: limited };
  const password = field(fd, "password");
  if (password !== field(fd, "confirm")) return { error: "The two passwords don't match." };
  const factors = (await backend.auth.mfaFactors(tokens)).filter((f) => f.verified);
  if (factors.length > 0) {
    const verified = await backend.auth.mfaVerify(tokens, factors[0].id, field(fd, "code"));
    if (!verified.ok) return { error: verified.error };
    tokens = verified.value;
  }
  const pwError = await checkNewPassword(password, {});
  if (pwError) return { error: pwError };
  const changed = await backend.auth.changePassword(tokens, password);
  if (!changed.ok) return { error: changed.error };
  await backend.auth.signOut(tokens, "global");
  await clearRecovery();
  await clearTokens();
  redirect("/login?reset=1");
}
