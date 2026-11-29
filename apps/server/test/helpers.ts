import { SessionHub } from "../src/hub.ts";
import { LlmRuntime } from "../src/llm-runtime.ts";
import { SessionStore } from "../src/store.ts";

/** A full server stack in memory: mock LLM, SQLite ":memory:", no network. */
export function testStack(fetch?: typeof globalThis.fetch) {
  let id = 0;
  const store = new SessionStore(":memory:");
  const runtime = new LlmRuntime(
    store,
    { provider: "mock", baseURL: "", apiKey: "", aliases: {} },
    { mockDelayMs: 0, fetch },
  );
  const hub = new SessionHub({
    llm: runtime.llm,
    director: () => runtime.director(),
    reporter: () => runtime.reporter(),
    store,
    clock: { now: () => Date.now() },
    newId: () => `id-${++id}`,
  });
  return { hub, runtime, store };
}

export function testHub(): SessionHub {
  return testStack().hub;
}
