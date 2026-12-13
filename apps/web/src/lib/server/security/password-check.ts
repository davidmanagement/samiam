import { validatePassword } from "@samiam/shared";
import { BREACHED_MESSAGE, checkBreachedPassword } from "./hibp";

/** Full password check for setting a new password: offline rules, then the breached-password lookup. Returns an error message or null. */
export async function checkNewPassword(
  password: string,
  context: { email?: string; displayName?: string },
  breachCheck: typeof checkBreachedPassword = checkBreachedPassword,
): Promise<string | null> {
  const rule = validatePassword(password, context);
  if (rule) return rule;
  return (await breachCheck(password)) === "breached" ? BREACHED_MESSAGE : null;
}
