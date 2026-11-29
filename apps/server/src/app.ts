import { trpcServer } from "@hono/trpc-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Config } from "./config.ts";
import type { SessionHub } from "./hub.ts";
import { createAppRouter } from "./router.ts";

export function createApp(config: Pick<Config, "corsOrigins" | "llmMode">, hub: SessionHub) {
  const app = new Hono();
  app.use("*", cors({ origin: config.corsOrigins }));
  app.get("/health", (c) => c.json({ ok: true, llmMode: config.llmMode }));
  app.use("/trpc/*", trpcServer({ router: createAppRouter(hub), endpoint: "/trpc" }));
  return app;
}
