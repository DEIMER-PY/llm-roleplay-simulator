import type { ScenarioDefinition } from "@sim/contracts";
import { describe, expect, it } from "vitest";
import { HeuristicDirector } from "../../src/director/heuristic.ts";
import { ResilientDirector } from "../../src/director/resilient.ts";
import { composeMemoryPrompt, parseMemoryNotes } from "../../src/prompt/memory.ts";
import { SessionEngine, type SessionEngineDeps } from "../../src/session/engine.ts";
import { isIntroRequest } from "../../src/session/intro.ts";
import { collectEvents, counterClock, counterIds, FakeLlm, sampleScenario } from "../fakes.ts";

function setup(scenario: ScenarioDefinition, extra: Partial<SessionEngineDeps> = {}) {
  const publisher = collectEvents();
  const llm = new FakeLlm({});
  const engine = new SessionEngine({
    scenario,
    language: "es",
    director: new ResilientDirector(new HeuristicDirector(), new HeuristicDirector(), "heuristic"),
    llm,
    publisher,
    clock: counterClock(),
    newId: counterIds(),
    ...extra,
  });
  return { engine, events: publisher.events, llm };
}

const systemOf = (llm: FakeLlm, i: number) => llm.calls[i]?.messages[0]?.content ?? "";

describe("introductions round", () => {
  it("gives the whole cast the floor in order, then hands back to the director", async () => {
    const { engine } = setup(sampleScenario());
    engine.startRound("intro");
    for (let i = 0; i < 4; i++) await engine.step();
    const intents = engine.transcript.map((t) => [t.speaker, t.intent]);
    expect(intents.slice(0, 3)).toEqual([
      ["lead", "introduce"],
      ["pm", "introduce"],
      ["hr", "introduce"],
    ]);
    expect(engine.transcript[3]?.intent).not.toBe("introduce");
  });

  it("starts when the user asks the team to introduce themselves", async () => {
    const { engine } = setup(sampleScenario());
    await engine.runUntilUser();
    engine.submitUserTurn("Buenos días, preséntense por favor");
    await engine.step();
    expect(engine.transcript.at(-1)).toMatchObject({ speaker: "lead", intent: "introduce" });
  });

  it("tells each persona the model it runs on while introducing itself", async () => {
    const { engine, llm } = setup(sampleScenario(), {
      modelLabel: (m) => `real-${m.id}`,
    });
    engine.startRound("intro");
    await engine.step();
    expect(systemOf(llm, 0)).toContain("real-lead");
    expect(systemOf(llm, 0)).toContain("Preséntate");
  });

  it("does not reveal the model outside introductions (and benchmarks)", async () => {
    const { engine, llm } = setup(sampleScenario(), { modelLabel: (m) => `real-${m.id}` });
    await engine.step();
    expect(systemOf(llm, 0)).not.toContain("real-lead");
  });
});

describe("team memory", () => {
  it("is part of every persona prompt", async () => {
    const { engine, llm } = setup(sampleScenario(), {
      memory: ["Bruno se encarga del backend", "Usamos PostgreSQL"],
    });
    await engine.step();
    expect(systemOf(llm, 0)).toContain("Memoria del equipo");
    expect(systemOf(llm, 0)).toContain("Usamos PostgreSQL");
  });

  it("asks for a JSON list of notes built from the call", () => {
    const [system, user] = composeMemoryPrompt({
      scenario: sampleScenario(),
      language: "en",
      transcript: [
        {
          id: "1",
          speaker: "lead",
          intent: "introduce",
          text: "I'm LEAD",
          startedAt: 0,
          endedAt: 1,
        },
      ],
      known: ["LEAD owns the backend"],
    });
    expect(system?.content).toContain("JSON");
    expect(user?.content).toContain("LEAD: I'm LEAD");
    expect(user?.content).toContain("LEAD owns the backend");
  });

  it("parses notes from fenced JSON and drops invalid ones", () => {
    const reply = [
      "Here you go:",
      "```json",
      '[{"kind":"role","text":"Ada reviews rubrics"},{"kind":"oops","text":"x"},{"kind":"fact","text":""},',
      '{"kind":"decision","text":"Ship on Friday"}]',
      "```",
    ].join("\n");
    expect(parseMemoryNotes(reply)).toEqual([
      { kind: "role", text: "Ada reviews rubrics" },
      { kind: "decision", text: "Ship on Friday" },
    ]);
    expect(parseMemoryNotes("no json here")).toEqual([]);
    expect(parseMemoryNotes("[not json")).toEqual([]);
  });

  it("keeps at most twelve notes", () => {
    const many = JSON.stringify(
      Array.from({ length: 20 }, (_, i) => ({ kind: "fact", text: `n${i}` })),
    );
    expect(parseMemoryNotes(many)).toHaveLength(12);
  });
});

describe("isIntroRequest", () => {
  it.each([
    "Preséntense por favor",
    "vale, cada uno se va a presentar",
    "Hagamos una ronda de presentaciones",
    "Let's start: please introduce yourselves",
  ])("detects %s", (text) => expect(isIntroRequest(text)).toBe(true));

  it.each(["Vamos a presentar el proyecto al cliente", "Introduce the new API"])(
    "ignores %s",
    (text) => expect(isIntroRequest(text)).toBe(false),
  );
});
