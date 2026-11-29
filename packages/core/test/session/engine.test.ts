import type { ScenarioDefinition, SessionEvent } from "@sim/contracts";
import { describe, expect, it, vi } from "vitest";
import { HeuristicDirector } from "../../src/director/heuristic.ts";
import { ResilientDirector } from "../../src/director/resilient.ts";
import { NotUsersTurnError } from "../../src/errors.ts";
import { SessionEngine } from "../../src/session/engine.ts";
import {
  collectEvents,
  counterClock,
  counterIds,
  deferred,
  FakeLlm,
  type FakeLlmOptions,
  persona,
  sampleScenario,
} from "../fakes.ts";

function setup(
  scenario: ScenarioDefinition,
  scripts: Record<string, string[][]> = {},
  opts: FakeLlmOptions = {},
) {
  const publisher = collectEvents();
  const engine = new SessionEngine({
    scenario,
    language: "es",
    director: new ResilientDirector(new HeuristicDirector(), new HeuristicDirector(), "heuristic"),
    llm: new FakeLlm(scripts, opts),
    publisher,
    clock: counterClock(),
    newId: counterIds(),
  });
  return { engine, events: publisher.events };
}

const types = (events: SessionEvent[]) => events.map((e) => e.type);
const observerPair = (maxTurns = 40) =>
  sampleScenario({
    userRole: "observer",
    cast: [persona("a"), persona("b")],
    rules: { maxTurns },
  });

describe("SessionEngine", () => {
  it("runs an observer session to max_turns with alternating speakers", async () => {
    const { engine, events } = setup(observerPair(4));
    await engine.runUntilUser();
    expect(engine.transcript.map((t) => t.speaker)).toEqual(["a", "b", "a", "b"]);
    expect(engine.status).toBe("ended");
    expect(events.at(-1)).toMatchObject({ type: "session.ended", reason: "max_turns" });
  });

  it("streams deltas and stores the full text", async () => {
    const { engine, events } = setup(observerPair(), { a: [["Ho", "la"]] });
    await engine.step();
    expect(types(events)).toEqual([
      "director.decided",
      "turn.started",
      "turn.delta",
      "turn.delta",
      "turn.ended",
    ]);
    expect(engine.transcript[0]?.text).toBe("Hola");
    expect(events.at(-1)).toMatchObject({ metrics: { model: "a" } });
  });

  it("numbers events 1..n without gaps", async () => {
    const { engine, events } = setup(observerPair(3));
    await engine.runUntilUser();
    expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i + 1));
  });

  it("yields to the participant after maxConsecutiveAiTurns", async () => {
    const { engine } = setup(sampleScenario());
    await engine.runUntilUser();
    expect(engine.transcript).toHaveLength(3);
    expect(engine.status).toBe("awaiting_user");
  });

  it("lets a raised hand take the floor after the current turn ends", async () => {
    const gate = deferred();
    const { engine, events } = setup(
      sampleScenario(),
      { lead: [["Ho", "la"]] },
      { gate: { personaId: "lead", afterChunks: 1, until: gate.promise } },
    );
    const run = engine.runUntilUser();
    await vi.waitFor(() => expect(types(events)).toContain("turn.delta"));
    engine.raiseHand();
    gate.resolve();
    await run;
    expect(engine.status).toBe("awaiting_user");
    expect(engine.transcript.map((t) => [t.speaker, t.text])).toEqual([["lead", "Hola"]]);
    const after = events.slice(events.findIndex((e) => e.type === "hand.raised"));
    expect(types(after)).not.toContain("turn.started");
  });

  it("survives a stream failure and keeps going", async () => {
    const { engine, events } = setup(
      observerPair(),
      { a: [["Ho", "la"]] },
      { failAfter: { personaId: "a", chunks: 1 } },
    );
    await engine.step();
    expect(events.at(-1)).toMatchObject({ type: "turn.ended", error: "upstream 503" });
    expect(engine.transcript[0]).toMatchObject({ text: "Ho", error: "upstream 503" });
    expect(engine.floorHolder).toBeNull();
    expect(engine.status).toBe("running");
    await engine.step();
    expect(engine.transcript[1]?.speaker).toBe("b");
  });

  it("rejects user input when it is not the user's turn", () => {
    const observer = setup(observerPair()).engine;
    expect(() => observer.submitUserTurn("x")).toThrow(NotUsersTurnError);
    expect(observer.transcript).toHaveLength(0);
    const participant = setup(sampleScenario()).engine;
    expect(participant.status).toBe("running");
    expect(() => participant.submitUserTurn("x")).toThrow(NotUsersTurnError);
  });

  it("accepts user input when awaiting the user", async () => {
    const { engine, events } = setup(sampleScenario());
    await engine.runUntilUser();
    const t = engine.submitUserTurn("Soy backend");
    expect(t).toMatchObject({ speaker: "user", text: "Soy backend" });
    expect(engine.status).toBe("running");
    expect(events.at(-1)).toMatchObject({ type: "user.spoke", text: "Soy backend" });
  });

  it("serializes concurrent steps", async () => {
    const { engine, events } = setup(observerPair());
    await Promise.all([engine.step(), engine.step()]);
    const firstEnd = types(events).indexOf("turn.ended");
    const secondStart = types(events).lastIndexOf("turn.started");
    expect(engine.transcript.map((t) => t.speaker)).toEqual(["a", "b"]);
    expect(firstEnd).toBeLessThan(secondStart);
  });
});
