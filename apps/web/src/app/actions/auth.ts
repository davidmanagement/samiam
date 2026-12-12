"use server";

import { MINIMUM_AGE } from "@samiam/shared";
import { redirect } from "next/navigation";
import { getBackend } from "@/lib/server/backend";
import { clearTokens, readTokens, writeTokens } from "@/lib/server/session";

/** Returned to the form; "values" lets the form keep what the user typed after React resets it. */
export type FormState = { error?: string; message?: string; values?: Record<string, string> } | undefined;

const field = (fd: FormData, name: string) => String(fd.get(name) ?? "");

export async function signUpAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { displayName: field(fd, "displayName"), email: field(fd, "email") };
  if (fd.get("ageConfirmed") !== "on") {
    return { error: "You must be " + MINIMUM_AGE + " or older to use SamIAm.", values };
  }
  if (fd.get("termsAccepted") !== "on") {
    return { error: "Please accept the principles and privacy terms to continue.", values };
  }
  const result = await getBackend().auth.signUp({
    email: field(fd, "email"),
    password: field(fd, "password"),
    displayName: field(fd, "displayName"),
  });
  if (!result.ok) return { error: result.error, values };
  if (result.value.status === "confirm-email") {
    return { message: "Check your email to confirm your account, then log in." };
  }
  await writeTokens(result.value.tokens);
  redirect("/dashboard");
}

export async function signInAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const result = await getBackend().auth.signIn(field(fd, "email"), field(fd, "password"));
  if (!result.ok) return { error: result.error, values: { email: field(fd, "email") } };
  await writeTokens(result.value);
  redirect("/dashboard");
}

export async function signOutAction(): Promise<void> {
  const tokens = await readTokens();
  if (tokens) await getBackend().auth.signOut(tokens);
  await clearTokens();
  redirect("/login");
}
