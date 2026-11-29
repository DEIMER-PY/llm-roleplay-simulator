import { describe, expect, it, vi } from "vitest";
import { createAppRouter } from "../src/router.ts";
import { testStack, until } from "./helpers.ts";

const never = () => new Promise<void>(() => {});

describe("live calls", () => {
  it("opens with the agenda when created with a topic", async () => {
    const { hub, store } = testStack();
    const { sessionId } = hub.create("tech-panel", "es", { topic: "Microservicios en pagos" });
    await hub.idle(sessionId);
    expect(hub.state(sessionId).topic).toBe("Microservicios en pagos");
    expect(store.events(sessionId)[0]).toMatchObject({
      type: "topic.changed",
      topic: "Microservicios en pagos",
    });
  });

  it("requires the agenda where the scenario asks for it", () => {
    const { hub } = testStack();
    expect(() => hub.create("open-meeting", "es")).toThrow(
      expect.objectContaining({ code: "BAD_REQUEST" }),
    );
    expect(() => hub.create("open-meeting", "es", { topic: "Plan de lanzamiento" })).not.toThrow();
  });

  it("with voice on, waits for the client to finish speaking each turn", async () => {
    const { hub } = testStack({ pause: never });
    const { sessionId } = hub.create("tech-panel", "es", { voice: true });
    await until(() => hub.state(sessionId).transcript.length === 1);
    await new Promise((r) => setTimeout(r, 30));
    expect(hub.state(sessionId).transcript).toHaveLength(1); // still waiting for the ack
    hub.ack(sessionId, hub.state(sessionId).transcript[0]?.id ?? "");
    await until(() => hub.state(sessionId).transcript.length === 2);
  });

  it("moves on after the timeout when no ack arrives", async () => {
    const pause = vi.fn(() => Promise.resolve());
    const { hub } = testStack({ pause });
    const { sessionId } = hub.create("tech-panel", "es");
    hub.setPacing(sessionId, true);
    await hub.idle(sessionId);
    expect(hub.state(sessionId).status).toBe("awaiting_user");
    const waits = pause.mock.calls.map((c) => (c as unknown as [number])[0]);
    expect(waits.every((ms) => ms >= 1000 && ms <= 30_000)).toBe(true);
  });

  it("without voice, leaves a short natural pause between turns", async () => {
    const pause = vi.fn(() => Promise.resolve());
    const { hub } = testStack({ pause });
    const { sessionId } = hub.create("tech-panel", "es");
    await hub.idle(sessionId);
    expect(pause).toHaveBeenCalledWith(600);
  });

  it("interrupts the persona speaking and lets the user talk mid-turn", async () => {
    const { hub, runtime, speech } = testStack({ mockDelayMs: 15 });
    const api = createAppRouter(hub, runtime, speech).createCaller({});
    const { sessionId } = await api.session.create({ scenarioId: "tech-panel", language: "es" });
    await until(() => hub.state(sessionId).lastSeq >= 3); // decided, started, first words
    expect(await api.session.interrupt({ sessionId })).toEqual({ interrupted: true });
    await hub.idle(sessionId);
    const state = hub.state(sessionId);
    expect(state.transcript[0]?.interrupted).toBe(true);
    expect(state.status).toBe("awaiting_user");

    await api.session.say({ sessionId, text: "Perdón, quería añadir algo" });
    await until(() => hub.state(sessionId).transcript.length >= 3);
    // a persona is speaking again: talking now is not a conflict, it cuts in
    await expect(api.session.say({ sessionId, text: "Una cosa más" })).resolves.toEqual({
      ok: true,
    });
  });

  it("changes the topic and sends reactions through the router", async () => {
    const { hub, runtime, store, speech } = testStack();
    const api = createAppRouter(hub, runtime, speech).createCaller({});
    const { sessionId } = await api.session.create({ scenarioId: "tech-panel", language: "en" });
    await hub.idle(sessionId);
    await api.session.setTopic({ sessionId, topic: "Hiring plan" });
    await api.session.react({ sessionId, reaction: "👏" });
    await hub.idle(sessionId);
    const types = store.events(sessionId).map((e) => e.type);
    expect(types).toContain("topic.changed");
    expect(types).toContain("user.reacted");
    expect(hub.state(sessionId).topic).toBe("Hiring plan");
    await expect(api.session.setTopic({ sessionId, topic: "x".repeat(281) })).rejects.toThrow();
  });
});
