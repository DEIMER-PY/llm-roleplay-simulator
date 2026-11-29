import type { ScenarioDefinition, SessionEvent } from "@sim/contracts";
import { describe, expect, it } from "vitest";
import { HeuristicDirector } from "../../src/director/heuristic.ts";
import { ResilientDirector } from "../../src/director/resilient.ts";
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
  const llm = new FakeLlm(scripts, opts);
  const engine = new SessionEngine({
    scenario,
    language: "es",
    director: new ResilientDirector(new HeuristicDirector(), new HeuristicDirector(), "heuristic"),
    llm,
    publisher,
    clock: counterClock(),
    newId: counterIds(),
  });
  return { engine, events: publisher.events, llm };
}

const types = (events: SessionEvent[]) => events.map((e) => e.type);
const systemOf = (llm: FakeLlm, i: number) => llm.calls[i]?.messages[0]?.content ?? "";
/** Lets queued promise callbacks run, so a turn in flight reaches its gated chunk. */
const tick = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe("SessionEngine live features", () => {
  it("puts the topic in every prompt and lets the host open it", async () => {
    const { engine, events, llm } = setup(sampleScenario());
    engine.setTopic("IA en salud");
    expect(events[0]).toMatchObject({ type: "topic.changed", topic: "IA en salud" });
    await engine.step();
    expect(engine.transcript[0]?.speaker).toBe("lead"); // first of the cast hosts
    expect(systemOf(llm, 0)).toContain("Tema de hoy: IA en salud");
    expect(engine.topic).toBe("IA en salud");
  });

  it("a topic change while waiting for the user hands the floor back to the host", async () => {
    const { engine } = setup(sampleScenario());
    await engine.runUntilUser();
    expect(engine.status).toBe("awaiting_user");
    engine.setTopic("Presupuesto 2027");
    expect(engine.status).toBe("running");
    await engine.step();
    expect(engine.transcript.at(-1)?.speaker).toBe("lead");
  });

  it("emits the mood and keeps the tag out of the text", async () => {
    const { engine, events } = setup(sampleScenario(), {
      lead: [["[[mood:skep", "tical]] Mmm,", " no sé."]],
    });
    await engine.step();
    expect(events).toContainEqual(
      expect.objectContaining({ type: "turn.mood", turnId: "turn-1", mood: "skeptical" }),
    );
    const deltas = events.flatMap((e) => (e.type === "turn.delta" ? [e.text] : []));
    expect(deltas.join("")).toBe("Mmm, no sé.");
    expect(engine.transcript[0]).toMatchObject({ text: "Mmm, no sé.", mood: "skeptical" });
  });

  it("interrupt aborts the turn in flight and gives the user the floor", async () => {
    const gate = deferred();
    const { engine, events, llm } = setup(
      sampleScenario(),
      { lead: [["Hola", " a todos", " y bienvenidos"]] },
      { gate: { personaId: "lead", afterChunks: 1, until: gate.promise } },
    );
    const run = engine.runUntilUser();
    await tick();
    expect(engine.interrupt()).toBe(true);
    await run;
    expect(engine.transcript[0]).toMatchObject({ text: "Hola", interrupted: true });
    expect(engine.status).toBe("awaiting_user");
    expect(types(events).slice(-2)).toEqual(["turn.interrupted", "turn.ended"]);
    expect(llm.calls[0]?.signal?.aborted).toBe(true);
    gate.resolve();
  });

  it("interrupt with nothing in flight is a no-op", async () => {
    const { engine, events } = setup(sampleScenario());
    expect(engine.interrupt()).toBe(false);
    expect(events).toHaveLength(0);
    expect(engine.status).toBe("running");
  });

  it("speaking during an AI turn interrupts it and records the user right after", async () => {
    const gate = deferred();
    const { engine, llm } = setup(
      sampleScenario(),
      { lead: [["Pregunta", " larga"]] },
      { gate: { personaId: "lead", afterChunks: 1, until: gate.promise } },
    );
    const run = engine.step();
    await tick();
    expect(engine.submitUserTurn("Perdón, una duda")).toBeNull(); // deferred to the boundary
    await run;
    await engine.step();
    expect(engine.transcript.map((t) => [t.speaker, t.text, t.interrupted ?? false])).toEqual([
      ["lead", "Pregunta", true],
      ["user", "Perdón, una duda", false],
      [engine.transcript[2]?.speaker, engine.transcript[2]?.text, false],
    ]);
    // the next persona sees the cut and the user's words
    const last = llm.calls.at(-1)?.messages ?? [];
    expect(last.map((m) => m.content).join("\n")).toContain("Pregunta (interrumpido)");
    gate.resolve();
  });

  it("the audience's words wait for the floor (hand raised)", async () => {
    const { engine, events } = setup(sampleScenario({ userRole: "audience" }));
    await engine.step();
    expect(engine.submitUserTurn("Tengo una pregunta")).toBeNull();
    expect(types(events)).toContain("hand.raised");
    await engine.step(); // director hands the floor to the user: pending text is recorded
    expect(engine.transcript.at(-1)).toMatchObject({ speaker: "user", text: "Tengo una pregunta" });
    expect(engine.status).toBe("running");
  });

  it("passes the latest reaction to the next speaker only", async () => {
    const { engine, events, llm } = setup(observerPairScenario());
    engine.react("👏");
    expect(events[0]).toMatchObject({ type: "user.reacted", reaction: "👏" });
    await engine.step();
    await engine.step();
    expect(systemOf(llm, 0)).toContain("👏");
    expect(systemOf(llm, 1)).not.toContain("👏");
  });
});

function observerPairScenario() {
  return sampleScenario({ userRole: "observer", cast: [persona("a"), persona("b")] });
}
