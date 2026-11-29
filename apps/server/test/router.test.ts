import { LlmSettingsSchema } from "@sim/contracts";
import { describe, expect, it } from "vitest";
import { createAppRouter } from "../src/router.ts";
import { testStack } from "./helpers.ts";

function caller(fetch?: typeof globalThis.fetch) {
  const { hub, runtime, store, speech } = testStack(fetch);
  return { hub, store, api: createAppRouter(hub, runtime, speech).createCaller({}) };
}

describe("appRouter", () => {
  it("lists scenarios", async () => {
    const { api } = caller();
    const list = await api.scenarios.list();
    expect(list.map((s) => s.id)).toContain("tech-panel");
  });

  it("creates a session and reads its state", async () => {
    const { api, hub } = caller();
    const { sessionId } = await api.session.create({ scenarioId: "tech-panel", language: "en" });
    await hub.idle(sessionId);
    const state = await api.session.state({ sessionId });
    expect(state.status).toBe("awaiting_user");
  });

  it("maps domain errors to tRPC codes", async () => {
    const { api } = caller();
    await expect(api.session.create({ scenarioId: "nope", language: "es" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(api.session.state({ sessionId: "nope" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    const { sessionId } = await api.session.create({
      scenarioId: "incident-benchmark",
      language: "es",
    });
    await expect(api.session.say({ sessionId, text: "hola" })).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("raises a hand in an audience scenario", async () => {
    const { api } = caller();
    const { sessionId } = await api.session.create({
      scenarioId: "rust-vs-c-debate",
      language: "es",
    });
    expect(await api.session.raiseHand({ sessionId })).toEqual({ accepted: true });
  });

  it("lists finished sessions in the history and replays them", async () => {
    const { api, hub } = caller();
    const { sessionId } = await api.session.create({ scenarioId: "tech-panel", language: "es" });
    await hub.idle(sessionId);
    await api.session.end({ sessionId });
    const [item] = await api.history.list();
    expect(item).toMatchObject({ id: sessionId, scenarioId: "tech-panel", status: "ended" });
    expect(item?.turns).toBeGreaterThan(0);
    await expect(api.session.say({ sessionId, text: "hola" })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await api.history.remove({ sessionId });
    expect(await api.history.list()).toEqual([]);
  });

  it("refuses to delete a call that is still running", async () => {
    const { api } = caller();
    const { sessionId } = await api.session.create({ scenarioId: "tech-panel", language: "es" });
    await expect(api.history.remove({ sessionId })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("saves provider settings without ever returning the key", async () => {
    const { api, store } = caller();
    expect(await api.settings.get()).toMatchObject({ provider: "mock", hasKey: false });
    const view = await api.settings.update({
      provider: "groq",
      baseURL: "https://api.groq.com/openai/v1",
      apiKey: "gsk_secret1234",
      aliases: { "persona-fast": "llama-3.3-70b-versatile" },
    });
    expect(view).toEqual({
      provider: "groq",
      baseURL: "https://api.groq.com/openai/v1",
      aliases: { "persona-fast": "llama-3.3-70b-versatile" },
      hasKey: true,
      keyHint: "…1234",
    });
    expect(JSON.stringify(await api.settings.get())).not.toContain("secret");
    // A partial update keeps the stored key.
    expect(await api.settings.update({ aliases: {} })).toMatchObject({ hasKey: true });
    expect(store.getSetting("llm", LlmSettingsSchema)?.apiKey).toBe("gsk_secret1234");
  });

  it("rejects a provider URL that is not http(s)", async () => {
    const { api } = caller();
    await expect(
      api.settings.update({ provider: "custom", baseURL: "ftp://x" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect((await api.settings.get()).provider).toBe("mock");
  });

  it("tests a candidate provider by listing its models", async () => {
    const fetch = async () => Response.json({ data: [{ id: "m2" }, { id: "m1" }] });
    const { api } = caller(fetch as typeof globalThis.fetch);
    expect(
      await api.settings.models({ provider: "openrouter", baseURL: "https://x/v1", apiKey: "k" }),
    ).toEqual(["m1", "m2"]);
    const failing = caller((async () =>
      Response.json({ error: "bad key" }, { status: 401 })) as typeof globalThis.fetch);
    await expect(
      failing.api.settings.models({ provider: "groq", baseURL: "https://x/v1", apiKey: "k" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: "401: bad key" });
  });
});
