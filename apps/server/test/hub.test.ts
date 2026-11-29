import { describe, expect, it } from "vitest";
import { HubError } from "../src/hub.ts";
import { testHub, testStack } from "./helpers.ts";

describe("SessionHub", () => {
  it("runs a panel until the candidate must answer", async () => {
    const hub = testHub();
    const { sessionId } = hub.create("tech-panel", "es");
    await hub.idle(sessionId);
    const state = hub.state(sessionId);
    expect(state.status).toBe("awaiting_user");
    expect(state.transcript.length).toBe(2);
  });

  it("replays only events after the given seq", async () => {
    const hub = testHub();
    const { sessionId } = hub.create("tech-panel", "es");
    await hub.idle(sessionId);
    const ac = new AbortController();
    const seen: number[] = [];
    for await (const e of hub.events(sessionId, 3, ac.signal)) {
      seen.push(e.seq);
      if (seen.length === 3) ac.abort();
    }
    expect(seen).toEqual([4, 5, 6]);
  });

  it("delivers live events to a waiting subscriber", async () => {
    const hub = testHub();
    const { sessionId } = hub.create("tech-panel", "es");
    await hub.idle(sessionId);
    const last = hub.state(sessionId).lastSeq;
    const ac = new AbortController();
    const next = (async () => {
      for await (const e of hub.events(sessionId, last, ac.signal)) {
        ac.abort();
        return e;
      }
    })();
    hub.say(sessionId, "Tengo 8 años de experiencia");
    expect(await next).toMatchObject({ type: "user.spoke", seq: last + 1 });
  });

  it("continues the session after the user speaks", async () => {
    const hub = testHub();
    const { sessionId } = hub.create("tech-panel", "es");
    await hub.idle(sessionId);
    hub.say(sessionId, "Hola");
    await hub.idle(sessionId);
    const speakers = hub.state(sessionId).transcript.map((t) => t.speaker);
    expect(speakers.slice(2, 3)).toEqual(["user"]);
    expect(speakers.length).toBeGreaterThan(3);
  });

  it("rejects unknown scenarios, unsupported languages, unknown sessions and off-turn input", async () => {
    const hub = testHub();
    expect(() => hub.create("nope", "es")).toThrow(expect.objectContaining({ code: "NOT_FOUND" }));
    expect(() => hub.state("nope")).toThrow(HubError);
    const observer = hub.create("incident-benchmark", "en").sessionId;
    expect(() => hub.say(observer, "hi")).toThrow(expect.objectContaining({ code: "CONFLICT" }));
    // the audience may speak anytime: the words wait for the floor (hand raised)
    const audience = hub.create("rust-vs-c-debate", "en").sessionId;
    expect(() => hub.say(audience, "hi")).not.toThrow();
  });

  it("ends a session on request, streams the report and closes subscriptions", async () => {
    const hub = testHub();
    const { sessionId } = hub.create("tech-panel", "en");
    await hub.idle(sessionId);
    await hub.end(sessionId);
    const state = hub.state(sessionId);
    expect(state.status).toBe("ended");
    expect(state.report).toMatch(/^## Report/);
    const types: string[] = [];
    for await (const e of hub.events(sessionId, 0)) types.push(e.type);
    expect(types.slice(-2)).toEqual(["report.ended", "session.ended"]);
  });

  it("ending twice is harmless", async () => {
    const hub = testHub();
    const { sessionId } = hub.create("rust-vs-c-debate", "es");
    await Promise.all([hub.end(sessionId), hub.end(sessionId)]);
    const ended = hub.state(sessionId);
    expect(ended.status).toBe("ended");
  });

  it("serves a finished session from the store exactly as it was streamed", async () => {
    const { hub, store } = testStack();
    const { sessionId } = hub.create("incident-benchmark", "es");
    await hub.idle(sessionId);
    const live: number[] = [];
    for await (const e of hub.events(sessionId, 0)) live.push(e.seq);
    expect(store.events(sessionId).map((e) => e.seq)).toEqual(live);
    const state = hub.state(sessionId);
    expect(state.status).toBe("ended");
    expect(state.transcript.length).toBeGreaterThan(0);
    expect(state.report).toMatch(/^## Informe/);
  });
});
