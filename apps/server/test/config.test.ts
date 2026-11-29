import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.ts";

describe("loadConfig", () => {
  it("falls back to mock mode without an API key", () => {
    const c = loadConfig({});
    expect(c).toMatchObject({
      port: 8787,
      llmMode: "mock",
      corsOrigins: ["http://localhost:8081"],
    });
  });
  it("uses the gateway when a key is present", () => {
    const c = loadConfig({ OMNIROUTE_API_KEY: "sk-1", CORS_ORIGINS: "a, b" });
    expect(c.llmMode).toBe("gateway");
    expect(c.corsOrigins).toEqual(["a", "b"]);
  });
  it("defaults the director and reporter combos", () => {
    expect(loadConfig({}).gateway).toMatchObject({
      directorModel: "persona-fast",
      reporterModel: "persona-reasoning",
    });
  });
  it("lets LLM_MODE force mock even with a key", () => {
    expect(loadConfig({ OMNIROUTE_API_KEY: "sk-1", LLM_MODE: "mock" }).llmMode).toBe("mock");
  });
});
