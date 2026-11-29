import { serveStatic } from "@hono/node-server/serve-static";
import { trpcServer } from "@hono/trpc-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Config } from "./config.ts";
import type { SessionHub } from "./hub.ts";
import type { LlmRuntime } from "./llm-runtime.ts";
import { createAppRouter } from "./router.ts";

export function createApp(
  config: Pick<Config, "corsOrigins" | "webDir">,
  hub: SessionHub,
  runtime: LlmRuntime,
) {
  const app = new Hono();
  app.use("*", cors({ origin: config.corsOrigins }));
  app.get("/health", (c) => c.json({ ok: true, llmMode: runtime.mode }));
  app.use("/trpc/*", trpcServer({ router: createAppRouter(hub, runtime), endpoint: "/trpc" }));
  if (config.webDir) {
    // Single-page app: real files first, everything else falls back to index.html.
    app.use("/*", serveStatic({ root: config.webDir }));
    app.get("*", serveStatic({ root: config.webDir, path: "index.html" }));
  }
  return app;
}
