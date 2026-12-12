export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err(error: string): { ok: false; error: string } {
  return { ok: false, error };
}
