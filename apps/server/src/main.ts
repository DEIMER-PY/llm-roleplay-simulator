import { randomUUID } from "node:crypto";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { SessionHub } from "./hub.ts";
import { LlmRuntime } from "./llm-runtime.ts";
import { SessionStore } from "./store.ts";

const config = loadConfig(process.env);
const store = new SessionStore(config.databasePath);
const interrupted = store.closeInterrupted(Date.now());
if (interrupted)
  console.log(`[server] closed ${interrupted} session(s) left open by a previous run`);

const runtime = new LlmRuntime(store, config.seed);
const hub = new SessionHub({
  llm: runtime.llm,
  director: () => runtime.director(),
  reporter: () => runtime.reporter(),
  store,
  clock: { now: () => Date.now() },
  newId: randomUUID,
});

const server = serve(
  { fetch: createApp(config, hub, runtime).fetch, port: config.port, hostname: config.host },
  (info) => {
    console.log(`[server] http://${config.host}:${info.port} (llm: ${runtime.mode})`);
    console.log(`[server] data: ${config.databasePath}`);
  },
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close();
    store.close();
    process.exit(0);
  });
}
