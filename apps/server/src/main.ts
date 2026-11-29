import { randomUUID } from "node:crypto";
import { serve } from "@hono/node-server";
import { HeuristicDirector } from "@sim/core";
import { createGatewayLlm, createMockLlm } from "@sim/llm";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { SessionHub } from "./hub.ts";

const config = loadConfig(process.env);
const llm =
  config.llmMode === "gateway"
    ? createGatewayLlm({ baseURL: config.gateway.baseURL, apiKey: config.gateway.apiKey })
    : createMockLlm();

const hub = new SessionHub({
  llm,
  director: new HeuristicDirector(),
  directorSource: "heuristic",
  clock: { now: () => Date.now() },
  newId: randomUUID,
});

serve({ fetch: createApp(config, hub).fetch, port: config.port }, (info) => {
  console.log(`[server] http://localhost:${info.port} (llm: ${config.llmMode})`);
});
