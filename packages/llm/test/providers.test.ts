import type { LlmPort, LlmStream } from "@sim/core";
import { describe, expect, it, vi } from "vitest";
import { withAliases } from "../src/aliases.ts";
import { listModels } from "../src/models.ts";

describe("withAliases", () => {
  const seen: string[] = [];
  const inner: LlmPort = {
    streamText: ({ model }) => {
      seen.push(model.id);
      return {
        textStream: (async function* () {})(),
        metrics: Promise.resolve({ model: model.id, ttftMs: 0, durationMs: 0 }),
      } as LlmStream;
    },
  };

  it("maps aliased ids and passes the rest through", () => {
    const llm = withAliases(inner, { "persona-fast": "llama-3.3-70b", blank: "  " });
    llm.streamText({ model: { kind: "combo", id: "persona-fast" }, messages: [] });
    llm.streamText({ model: { kind: "model", id: "other" }, messages: [] });
    llm.streamText({ model: { kind: "model", id: "blank" }, messages: [] });
    expect(seen).toEqual(["llama-3.3-70b", "other", "blank"]);
  });
});

describe("listModels", () => {
  it("returns sorted model ids and sends the key", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ data: [{ id: "b-model" }, { id: "a-model" }, { nope: 1 }] }),
    );
    const ids = await listModels({ baseURL: "https://api.x/v1/", apiKey: "sk", fetch });
    expect(ids).toEqual(["a-model", "b-model"]);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.x/v1/models");
    expect(init.headers).toEqual({ Authorization: "Bearer sk" });
  });

  it("surfaces the provider's error message", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ error: { message: "Invalid API key" } }, { status: 401 }),
    );
    await expect(listModels({ baseURL: "https://api.x/v1", apiKey: "bad", fetch })).rejects.toThrow(
      "401: Invalid API key",
    );
  });
});
