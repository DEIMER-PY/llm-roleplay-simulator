import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.ts";

describe("loadConfig", () => {
  it("defaults to a private, offline server", () => {
    const c = loadConfig({});
    expect(c).toMatchObject({
      port: 8787,
      host: "127.0.0.1",
      databasePath: "data/sim.db",
      corsOrigins: ["http://localhost:8081"],
      seed: { provider: "mock" },
    });
    expect(c.webDir).toBeUndefined();
  });

  it("seeds OmniRoute when a key is present", () => {
    const c = loadConfig({ OMNIROUTE_API_KEY: " sk-1 ", CORS_ORIGINS: "a, b" });
    expect(c.seed).toEqual({
      provider: "omniroute",
      baseURL: "http://localhost:20128/v1",
      apiKey: "sk-1",
      aliases: {},
    });
    expect(c.corsOrigins).toEqual(["a", "b"]);
  });

  it("lets LLM_MODE force mock even with a key", () => {
    expect(loadConfig({ OMNIROUTE_API_KEY: "sk-1", LLM_MODE: "mock" }).seed.provider).toBe("mock");
  });
});
