import { SessionHub, type SessionHubDeps } from "../src/hub.ts";
import { LlmRuntime } from "../src/llm-runtime.ts";
import { SpeechRuntime } from "../src/speech-runtime.ts";
import { SessionStore } from "../src/store.ts";

export interface TestStackOptions {
  fetch?: typeof globalThis.fetch;
  /** Delay between mock chunks; > 0 keeps a turn in flight long enough to interrupt it. */
  mockDelayMs?: number;
  /** Pause between turns; instant by default so tests do not wait for pacing. */
  pause?: SessionHubDeps["pause"];
}

/** A full server stack in memory: mock LLM, SQLite ":memory:", no network. */
export function testStack(opts: TestStackOptions | typeof globalThis.fetch = {}) {
  const {
    fetch,
    mockDelayMs = 0,
    pause = () => Promise.resolve(),
  } = typeof opts === "function" ? { fetch: opts } : opts;
  let id = 0;
  const store = new SessionStore(":memory:");
  const runtime = new LlmRuntime(
    store,
    { provider: "mock", baseURL: "", apiKey: "", aliases: {} },
    { mockDelayMs, fetch },
  );
  const hub = new SessionHub({
    llm: runtime.llm,
    director: () => runtime.director(),
    reporter: () => runtime.reporter(),
    modelLabel: (model) => runtime.modelLabel(model),
    store,
    clock: { now: () => Date.now() },
    newId: () => `id-${++id}`,
    pause,
  });
  const speech = new SpeechRuntime(store, { sharedKey: () => runtime.geminiKey(), fetch });
  return { hub, runtime, store, speech };
}

export function testHub(): SessionHub {
  return testStack().hub;
}

/** Polls until `check` passes (or fails after ~2 s). */
export async function until(check: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error("condition not met in time");
    await new Promise((r) => setTimeout(r, 5));
  }
}
