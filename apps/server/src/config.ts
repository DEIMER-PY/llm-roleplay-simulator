import { z } from "zod";

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8787),
  LLM_MODE: z.enum(["gateway", "mock"]).optional(),
  OMNIROUTE_BASE_URL: z.string().url().default("http://localhost:20128/v1"),
  OMNIROUTE_API_KEY: z.string().optional(),
  DIRECTOR_MODEL: z.string().default("persona-fast"),
  REPORTER_MODEL: z.string().default("persona-reasoning"),
  CORS_ORIGINS: z.string().default("http://localhost:8081"),
});

export interface Config {
  port: number;
  llmMode: "gateway" | "mock";
  gateway: { baseURL: string; apiKey: string; directorModel: string; reporterModel: string };
  corsOrigins: string[];
}

/** Without an OmniRoute key the server falls back to the offline mock LLM. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const e = EnvSchema.parse(env);
  const apiKey = e.OMNIROUTE_API_KEY?.trim() ?? "";
  const llmMode = e.LLM_MODE ?? (apiKey ? "gateway" : "mock");
  return {
    port: e.PORT,
    llmMode,
    gateway: {
      baseURL: e.OMNIROUTE_BASE_URL,
      apiKey,
      directorModel: e.DIRECTOR_MODEL,
      reporterModel: e.REPORTER_MODEL,
    },
    corsOrigins: e.CORS_ORIGINS.split(",")
      .map((o) => o.trim())
      .filter(Boolean),
  };
}
