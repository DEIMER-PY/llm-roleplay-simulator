import { serveStatic } from "@hono/node-server/serve-static";
import { trpcServer } from "@hono/trpc-server";
import { TtsRequestSchema } from "@sim/contracts";
import { TtsError } from "@sim/llm";
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { Config } from "./config.ts";
import type { SessionHub } from "./hub.ts";
import type { LlmRuntime } from "./llm-runtime.ts";
import { createAppRouter } from "./router.ts";
import type { SpeechRuntime } from "./speech-runtime.ts";

export function createApp(
  config: Pick<Config, "corsOrigins" | "webDir">,
  hub: SessionHub,
  runtime: LlmRuntime,
  speech: SpeechRuntime,
) {
  const app = new Hono();
  app.use("*", cors({ origin: config.corsOrigins }));
  app.get("/health", (c) => c.json({ ok: true, llmMode: runtime.mode }));
  app.use(
    "/trpc/*",
    trpcServer({ router: createAppRouter(hub, runtime, speech), endpoint: "/trpc" }),
  );
  // Binary audio, so a plain route rather than tRPC. Any failure is a status the client
  // reads as "use the device voice for this sentence".
  app.post("/tts", async (c) => {
    const req = TtsRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!req.success) return c.json({ error: "invalid request" }, 400);
    try {
      const wav = await speech.synthesize(req.data, c.req.raw.signal);
      return c.body(wav.slice().buffer, 200, {
        "content-type": "audio/wav",
        "cache-control": "no-store",
      });
    } catch (err) {
      const status = err instanceof TtsError ? err.status : 502;
      const code = (status >= 400 && status < 600 ? status : 502) as ContentfulStatusCode;
      if (status !== 409 && status !== 429) console.error("[tts]", err);
      return c.json({ error: err instanceof Error ? err.message : String(err) }, code);
    }
  });
  if (config.webDir) {
    // Single-page app: real files first, everything else falls back to index.html.
    app.use("/*", serveStatic({ root: config.webDir }));
    app.get("*", serveStatic({ root: config.webDir, path: "index.html" }));
  }
  return app;
}
