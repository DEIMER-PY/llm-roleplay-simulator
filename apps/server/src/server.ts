import { randomUUID } from "node:crypto";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import type { Config } from "./config.ts";
import { SessionHub } from "./hub.ts";
import { LlmRuntime } from "./llm-runtime.ts";
import { SpeechRuntime } from "./speech-runtime.ts";
import { SessionStore } from "./store.ts";

export interface RunningServer {
  url: string;
  close(): void;
}

/** Composition root shared by the dev entry (main.ts) and the packaged one (standalone.ts). */
export function startServer(config: Config): Promise<RunningServer> {
  const store = new SessionStore(config.databasePath);
  const interrupted = store.closeInterrupted(Date.now());
  if (interrupted)
    console.log(`[server] closed ${interrupted} call(s) left open by a previous run`);

  const runtime = new LlmRuntime(store, config.seed);
  const speech = new SpeechRuntime(store, { sharedKey: () => runtime.geminiKey() });
  const hub = new SessionHub({
    llm: runtime.llm,
    director: () => runtime.director(),
    reporter: () => runtime.reporter(),
    modelLabel: (model) => runtime.modelLabel(model),
    store,
    clock: { now: () => Date.now() },
    newId: randomUUID,
  });

  return new Promise((resolve, reject) => {
    const server = serve(
      {
        fetch: createApp(config, hub, runtime, speech).fetch,
        port: config.port,
        hostname: config.host,
      },
      (info) => {
        const url = `http://${config.host}:${info.port}`;
        console.log(`[server] ${url} (llm: ${runtime.mode})`);
        console.log(`[server] data: ${config.databasePath}`);
        resolve({
          url,
          close: () => {
            server.close();
            store.close();
          },
        });
      },
    );
    server.once("error", (err) => {
      store.close();
      reject(err);
    });
  });
}

/** Closes cleanly on Ctrl+C or when the desktop shell stops the process. */
export function closeOnSignals(server: RunningServer) {
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      server.close();
      process.exit(0);
    });
  }
}
