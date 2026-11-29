import { randomUUID } from "node:crypto";
import { serve } from "@hono/node-server";
import type { ModelRef } from "@sim/contracts";
import { type DirectorPolicy, HeuristicDirector, LlmDirector } from "@sim/core";
import { createGatewayLlm, createMockLlm } from "@sim/llm";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { SessionHub } from "./hub.ts";

const config = loadConfig(process.env);
const llm =
  config.llmMode === "gateway"
    ? createGatewayLlm({ baseURL: config.gateway.baseURL, apiKey: config.gateway.apiKey })
    : createMockLlm();

const combo = (id: string): ModelRef => ({ kind: "combo", id });
const gateway = config.llmMode === "gateway";
// The AI director picks speakers from context; the heuristic one is its offline fallback.
const director: DirectorPolicy = gateway
  ? new LlmDirector(llm, combo(config.gateway.directorModel))
  : new HeuristicDirector();

const hub = new SessionHub({
  llm,
  director,
  directorSource: gateway ? "llm" : "heuristic",
  reporter: gateway ? combo(config.gateway.reporterModel) : { kind: "model", id: "mock" },
  clock: { now: () => Date.now() },
  newId: randomUUID,
});

serve({ fetch: createApp(config, hub).fetch, port: config.port }, (info) => {
  console.log(`[server] http://localhost:${info.port} (llm: ${config.llmMode})`);
});
