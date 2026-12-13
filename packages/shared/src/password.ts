import { PASSWORD_MAX, PASSWORD_MIN } from "./constants";

/**
 * Password rules and a strength estimate. Pure functions, used by the sign-up form (live meter) and by the server.
 * Rules follow NIST SP 800-63B: length matters most, no forced symbol/case mixes, block common and breached passwords.
 * The breached-password lookup (Have I Been Pwned range API) is server-side only; see apps/web/src/lib/server/security/hibp.ts.
 */

/** A short list of the most common passwords that satisfy a 12-character minimum. Not exhaustive: the breach check is the real filter. */
const COMMON = new Set([
  "passwordpassword", "password1234", "password12345", "password123456", "123456789012", "1234567890123", "12345678901234",
  "qwertyuiop12", "qwertyuiopas", "qwertyuiop123", "qwertyuiopasdf", "1q2w3e4r5t6y", "1qaz2wsx3edc", "iloveyou1234", "iloveyou12345",
  "letmein123456", "welcome12345", "welcome123456", "administrator", "abcdefghijkl", "abcdefghijklmnop", "abc123abc123",
  "changeme1234", "changemenow", "passw0rd1234", "p@ssw0rd1234", "trustno1trustno1", "monkey123456", "football1234", "baseball1234",
  "samiam123456", "samiampassword", "samiamsamiam", "123123123123", "111111111111", "000000000000", "aaaaaaaaaaaa", "zxcvbnm12345",
  "asdfghjkl123", "asdfghjklqwe", "superman1234", "starwars1234", "princess1234", "dragon123456", "sunshine1234", "master123456",
]);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export interface PasswordContext {
  email?: string;
  displayName?: string;
}

/** True when the password is just a repeated character or a plain ascending/descending run (e.g. aaaaaaaaaaaa, 123456789012). */
function isTrivialPattern(password: string): boolean {
  if (new Set(password).size <= 3) return true;
  const digitsOnly = /^[0-9]+$/.test(password);
  let step = 0;
  for (let i = 1; i < password.length; i++) {
    let d = password.charCodeAt(i) - password.charCodeAt(i - 1);
    if (digitsOnly) d = ((d % 10) + 10) % 10; // 9 -> 0 wraps, so 1234567890123 is still a plain run
    if (i === 1) step = d;
    else if (d !== step) return false;
  }
  return digitsOnly ? step === 0 || step === 1 || step === 9 : Math.abs(step) <= 1;
}

/** Returns an error message, or null when the password is acceptable (offline rules only). */
export function validatePassword(password: string, context: PasswordContext = {}): string | null {
  if (password.length < PASSWORD_MIN) return "Password must be at least " + PASSWORD_MIN + " characters.";
  if (password.length > PASSWORD_MAX) return "Password must be at most " + PASSWORD_MAX + " characters.";
  const n = norm(password);
  if (COMMON.has(n) || isTrivialPattern(password)) return "That password is too common or too easy to guess. Try a few unrelated words instead.";
  const local = norm((context.email ?? "").split("@")[0] ?? "");
  if (local.length >= 4 && n.includes(local)) return "Your password shouldn't contain your email name.";
  const name = norm(context.displayName ?? "");
  if (name.length >= 4 && n.includes(name)) return "Your password shouldn't contain your name.";
  return null;
}

export interface PasswordStrength {
  /** 0 = very weak ... 4 = strong */
  score: 0 | 1 | 2 | 3 | 4;
  label: "Too short" | "Weak" | "Fair" | "Good" | "Strong";
  /** True when validatePassword would accept it. */
  acceptable: boolean;
  tip: string;
}

/** Rough strength estimate for the live meter: rewards length and variety, punishes common words and repeats. */
export function passwordStrength(password: string, context: PasswordContext = {}): PasswordStrength {
  if (password.length === 0) return { score: 0, label: "Too short", acceptable: false, tip: "Use at least " + PASSWORD_MIN + " characters. A few unrelated words works well." };
  const error = validatePassword(password, context);
  if (password.length < PASSWORD_MIN) {
    return { score: 0, label: "Too short", acceptable: false, tip: (PASSWORD_MIN - password.length) + " more character" + (PASSWORD_MIN - password.length === 1 ? "" : "s") + " to go." };
  }
  if (error) return { score: 1, label: "Weak", acceptable: false, tip: error };
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((re) => re.test(password)).length;
  const unique = new Set(password).size;
  const bits = password.length * Math.log2(Math.max(2, Math.min(unique, 12 + classes * 8)));
  let score: 1 | 2 | 3 | 4 = bits >= 85 ? 4 : bits >= 64 ? 3 : bits >= 46 ? 2 : 1;
  if (password.length >= 20 && unique >= 10) score = Math.max(score, 3) as 1 | 2 | 3 | 4;
  const label = (["Weak", "Fair", "Good", "Strong"] as const)[score - 1];
  const tip = score >= 3 ? "Nice. Longer is always stronger." : "Add more length or a few unrelated words to make it stronger.";
  return { score, label, acceptable: true, tip };
}
