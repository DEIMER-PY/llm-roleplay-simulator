export interface ListModelsOptions {
  baseURL: string;
  apiKey: string;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
}

/**
 * Asks an OpenAI-compatible endpoint which models it serves (GET /models). Doubles as the
 * "test connection" check: a bad URL or key fails here with the provider's own message.
 */
export async function listModels(opts: ListModelsOptions): Promise<string[]> {
  const doFetch = opts.fetch ?? globalThis.fetch;
  const url = `${opts.baseURL.replace(/\/+$/, "")}/models`;
  const res = await doFetch(url, {
    headers: opts.apiKey ? { Authorization: `Bearer ${opts.apiKey}` } : {},
    signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
  });
  const body: unknown = await res.json().catch(() => undefined);
  if (!res.ok) throw new Error(`${res.status}: ${providerMessage(body) ?? res.statusText}`);
  const data = (body as { data?: unknown } | undefined)?.data;
  if (!Array.isArray(data)) throw new Error("unexpected /models response");
  return data
    .map((m) => (m as { id?: unknown }).id)
    .filter((id): id is string => typeof id === "string")
    .sort();
}

function providerMessage(body: unknown): string | undefined {
  const err = (body as { error?: unknown } | undefined)?.error;
  if (typeof err === "string") return err;
  const message = (err as { message?: unknown } | undefined)?.message;
  return typeof message === "string" ? message : undefined;
}
