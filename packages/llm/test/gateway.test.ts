import { describe, expect, it, vi } from "vitest";
import { createGatewayLlm } from "../src/gateway.ts";
import { drain, sseResponse } from "./helpers.ts";

const messages = [
  { role: "system" as const, content: "Eres Lucía." },
  { role: "user" as const, content: "PM: Hola" },
];
const model = { kind: "combo" as const, id: "persona-fast" };

describe("createGatewayLlm", () => {
  it("streams text chunks and reports metrics", async () => {
    const fetch = vi.fn(async () => sseResponse(["Ho", "la"]));
    const llm = createGatewayLlm({ baseURL: "http://gw/v1", apiKey: "k", fetch });
    const stream = llm.streamText({ model, messages });
    expect((await drain(stream)).join("")).toBe("Hola");
    const metrics = await stream.metrics;
    expect(metrics).toMatchObject({ model: "persona-fast", outputTokens: 2 });
    expect(metrics.ttftMs).toBeGreaterThanOrEqual(0);
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("persona-fast");
    expect(body.messages[0]).toMatchObject({ role: "system", content: "Eres Lucía." });
  });

  it("sends the output cap as max_tokens", async () => {
    const fetch = vi.fn(async () => sseResponse(["ok"]));
    const llm = createGatewayLlm({ baseURL: "http://gw/v1", apiKey: "k", fetch });
    await drain(llm.streamText({ model, messages, maxOutputTokens: 400 }));
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).max_tokens).toBe(400);
  });

  it("propagates gateway errors through the text stream", async () => {
    const fetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: { message: "rate limited" } }), { status: 429 }),
    );
    const llm = createGatewayLlm({ baseURL: "http://gw/v1", apiKey: "k", fetch, maxRetries: 0 });
    const stream = llm.streamText({ model, messages });
    await expect(drain(stream)).rejects.toThrow();
    await expect(stream.metrics).rejects.toThrow();
  });
});
