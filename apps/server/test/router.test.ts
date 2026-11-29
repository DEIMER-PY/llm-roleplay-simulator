import { describe, expect, it } from "vitest";
import { createAppRouter } from "../src/router.ts";
import { testHub } from "./helpers.ts";

function caller() {
  const hub = testHub();
  return { hub, api: createAppRouter(hub).createCaller({}) };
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
});
