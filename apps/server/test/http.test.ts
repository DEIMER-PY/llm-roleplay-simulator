import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { testHub } from "./helpers.ts";

const config = { corsOrigins: ["http://localhost:8081"], llmMode: "mock" as const };

describe("HTTP app", () => {
  it("reports health", async () => {
    const res = await createApp(config, testHub()).request("/health");
    expect(await res.json()).toEqual({ ok: true, llmMode: "mock" });
  });

  it("streams session events as server-sent events", async () => {
    const hub = testHub();
    const app = createApp(config, hub);
    const { sessionId } = hub.create("tech-panel", "es");
    await hub.idle(sessionId);
    const input = encodeURIComponent(JSON.stringify({ sessionId }));
    const res = await app.request(`/trpc/session.events?input=${input}`);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    let text = "";
    while (reader && !text.includes("turn.started")) {
      const { value, done } = await reader.read();
      if (done) break;
      text += decoder.decode(value);
    }
    await reader?.cancel();
    expect(text).toContain("turn.started");
    expect(text).toMatch(/id: ?1/);
  });

  it("allows the configured CORS origin", async () => {
    const res = await createApp(config, testHub()).request("/health", {
      headers: { origin: "http://localhost:8081" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe("http://localhost:8081");
  });
});
