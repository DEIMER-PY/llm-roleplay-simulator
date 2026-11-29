import type { ModelRef, ScenarioDefinition, SessionEvent } from "@sim/contracts";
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
  failOnce?: SessionEvent["type"],
  reporter?: ModelRef,
) {
  const publisher = collectEvents(failOnce);
  const llm = new FakeLlm(scripts, opts);
  const engine = new SessionEngine({
    scenario,
    language: "es",
    director: new ResilientDirector(new HeuristicDirector(), new HeuristicDirector(), "heuristic"),
    llm,
    publisher,
    clock: counterClock(),
    newId: counterIds(),
    reporter,
  });
  return { engine, events: publisher.events, llm };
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
    expect(participant.submitUserTurn("x")).toBeNull(); // kept for the next turn boundary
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

  it("recovers after a publisher failure", async () => {
    const { engine } = setup(observerPair(), {}, {}, "director.decided");
    await expect(engine.step()).rejects.toThrow("subscriber failed");
    await engine.step();
    expect(engine.transcript).toHaveLength(1);
  });

  it("releases the floor when publishing turn.started fails", async () => {
    const { engine } = setup(observerPair(), {}, {}, "turn.started");
    await expect(engine.step()).rejects.toThrow("subscriber failed");
    expect(engine.floorHolder).toBeNull();
    await engine.step();
    expect(engine.transcript.at(-1)?.speaker).toBeDefined();
  });

  it("does not leak a rejected metrics promise when the stream fails", async () => {
    const { engine, events } = setup(
      observerPair(),
      { a: [["Ho", "la"]] },
      { failAfter: { personaId: "a", chunks: 1 }, metricsRejectFor: "a" },
    );
    await engine.step();
    expect(events.at(-1)).toMatchObject({ type: "turn.ended", error: "upstream 503" });
  });

  it("ignores a raised hand from an observer", () => {
    const { engine, events } = setup(observerPair());
    expect(engine.raiseHand()).toBe(false);
    expect(events).toHaveLength(0);
  });

  it("lets the audience speak only after raising a hand", async () => {
    const { engine } = setup(sampleScenario({ userRole: "audience", rules: { maxTurns: 6 } }));
    await engine.step();
    await engine.step();
    await engine.step();
    await engine.step();
    expect(engine.status).toBe("running");
    expect(engine.raiseHand()).toBe(true);
    await engine.runUntilUser();
    expect(engine.status).toBe("awaiting_user");
  });

  describe("ending", () => {
    const reporter: ModelRef = { kind: "model", id: "judge" };

    it("stores per-turn metrics in the transcript", async () => {
      const { engine } = setup(observerPair());
      await engine.step();
      expect(engine.transcript[0]?.metrics).toEqual({ model: "a", ttftMs: 1, durationMs: 2 });
    });

    it("end() without a reporter closes the session immediately", async () => {
      const { engine, events } = setup(observerPair());
      await engine.step();
      await engine.end();
      expect(engine.status).toBe("ended");
      expect(types(events).slice(-1)).toEqual(["session.ended"]);
      expect(events.at(-1)).toMatchObject({ reason: "closed" });
    });

    it("streams the report before session.ended when a reporter is set", async () => {
      const { engine, events, llm } = setup(
        observerPair(),
        { judge: [["## Ve", "redicto"]] },
        {},
        undefined,
        reporter,
      );
      await engine.step();
      await engine.end();
      expect(types(events).slice(-4)).toEqual([
        "report.delta",
        "report.delta",
        "report.ended",
        "session.ended",
      ]);
      expect(engine.report).toBe("## Veredicto");
      expect(llm.calls.at(-1)?.model).toEqual(reporter);
    });

    it("also reports when the session reaches max_turns", async () => {
      const { engine, events } = setup(observerPair(2), {}, {}, undefined, reporter);
      await engine.runUntilUser();
      expect(types(events).slice(-3)).toEqual(["report.delta", "report.ended", "session.ended"]);
      expect(events.at(-1)).toMatchObject({ reason: "max_turns" });
    });

    it("captures a reporter failure and still ends", async () => {
      const { engine, events } = setup(
        observerPair(),
        { judge: [["x", "y"]] },
        { failAfter: { personaId: "judge", chunks: 1 } },
        undefined,
        reporter,
      );
      await engine.end();
      expect(events.at(-2)).toMatchObject({ type: "report.ended", error: "upstream 503" });
      expect(engine.status).toBe("ended");
    });

    it("end() is idempotent and stops further steps", async () => {
      const { engine, events } = setup(observerPair());
      await engine.end();
      await engine.end();
      await engine.step();
      expect(types(events)).toEqual(["session.ended"]);
    });

    it("end() works while awaiting the user", async () => {
      const { engine } = setup(sampleScenario({ rules: { maxConsecutiveAiTurns: 1 } }));
      await engine.runUntilUser();
      expect(engine.status).toBe("awaiting_user");
      await engine.end();
      expect(engine.status).toBe("ended");
      expect(() => engine.submitUserTurn("hola")).toThrow(NotUsersTurnError);
    });
  });
});
