/** Reads claims from a JWT WITHOUT verifying it. Only use on tokens the auth server has already validated, or for non-security decisions (when to refresh). */
export function decodeJwtClaims(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Authenticator assurance level: "aal2" once the user has passed a second factor. */
export const jwtAal = (token: string): string | null => {
  const aal = decodeJwtClaims(token)?.aal;
  return typeof aal === "string" ? aal : null;
};

/** Seconds until expiry (negative when expired), or null when the token isn't a JWT with an exp claim. */
export function jwtSecondsLeft(token: string, nowMs: number = Date.now()): number | null {
  const exp = decodeJwtClaims(token)?.exp;
  return typeof exp === "number" ? exp - Math.floor(nowMs / 1000) : null;
}
