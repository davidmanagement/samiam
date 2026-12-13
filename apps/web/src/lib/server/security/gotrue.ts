/** Thin client for the Supabase Auth (GoTrue) REST API, used where the user's own token must be sent (MFA, password change, scoped sign-out). */
export interface GoTrueResponse<T = Record<string, unknown>> {
  status: number;
  ok: boolean;
  json: T;
}

export async function gotrue<T = Record<string, unknown>>(
  baseUrl: string,
  anonKey: string,
  path: string,
  init: { method?: string; token?: string; body?: unknown; fetchImpl?: typeof fetch } = {},
): Promise<GoTrueResponse<T>> {
  const doFetch = init.fetchImpl ?? fetch;
  const res = await doFetch(baseUrl.replace(/\/+$/, "") + "/auth/v1" + path, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: {
      apikey: anonKey,
      "Content-Type": "application/json",
      Authorization: "Bearer " + (init.token ?? anonKey),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  let json: unknown = {};
  try {
    json = await res.json();
  } catch {
    json = {};
  }
  return { status: res.status, ok: res.ok, json: json as T };
}
