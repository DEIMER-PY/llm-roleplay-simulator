import type { LlmSettings } from "@sim/contracts";
import { z } from "zod";

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8787),
  /** 127.0.0.1 keeps the API (and your keys) private; use 0.0.0.0 to test from a phone. */
  HOST: z.string().default("127.0.0.1"),
  DATABASE_PATH: z.string().default("data/sim.db"),
  /** Folder with the exported web app to serve at "/" (desktop and single-file builds). */
  WEB_DIR: z.string().optional(),
  LLM_MODE: z.enum(["gateway", "mock"]).optional(),
  OMNIROUTE_BASE_URL: z.string().url().default("http://localhost:20128/v1"),
  OMNIROUTE_API_KEY: z.string().optional(),
  CORS_ORIGINS: z.string().default("http://localhost:8081"),
});

export interface Config {
  port: number;
  host: string;
  databasePath: string;
  webDir?: string;
  /** Initial LLM settings, used only until the user saves their own from the app. */
  seed: LlmSettings;
  corsOrigins: string[];
}

export function loadConfig(env: Record<string, string | undefined>): Config {
  const e = EnvSchema.parse(env);
  const apiKey = e.OMNIROUTE_API_KEY?.trim() ?? "";
  const gateway = (e.LLM_MODE ?? (apiKey ? "gateway" : "mock")) === "gateway";
  return {
    port: e.PORT,
    host: e.HOST,
    databasePath: e.DATABASE_PATH,
    webDir: e.WEB_DIR,
    seed: gateway
      ? { provider: "omniroute", baseURL: e.OMNIROUTE_BASE_URL, apiKey, aliases: {} }
      : { provider: "mock", baseURL: "", apiKey: "", aliases: {} },
    corsOrigins: e.CORS_ORIGINS.split(",")
      .map((o) => o.trim())
      .filter(Boolean),
  };
}
