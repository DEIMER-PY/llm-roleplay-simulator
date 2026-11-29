import { MEMORY_COPY } from "@sim/core";
import { describe, expect, it, vi } from "vitest";
import { createAppRouter } from "../src/router.ts";
import { SessionStore } from "../src/store.ts";
import { testStack } from "./helpers.ts";

describe("team memory store", () => {
  it("skips notes it already has (case, accents and final period ignored)", () => {
    const store = new SessionStore(":memory:");
    let n = 0;
    const stamp = { createdAt: 1, newId: () => `m${++n}` };
    const first = store.addMemory(
      "project-team",
      [
        { kind: "role", text: "Bruno se encarga del backend" },
        { kind: "fact", text: "Usamos PostgreSQL." },
      ],
      stamp,
    );
    expect(first).toHaveLength(2);
    const again = store.addMemory(
      "project-team",
      [
        { kind: "role", text: "bruno se encarga del BACKEND." },
        { kind: "fact", text: "Usamos  PostgreSQL" },
        { kind: "decision", text: "Lanzamos el viernes" },
      ],
      stamp,
    );
    expect(again.map((x) => x.text)).toEqual(["Lanzamos el viernes"]);
    expect(store.memory("project-team")).toHaveLength(3);
    expect(store.memory("open-meeting")).toHaveLength(0);
  });
});

describe("introductions and team memory", () => {
  it("introduces the team, remembers it, and briefs the next meeting", async () => {
    const { hub, runtime, store } = testStack();
    const first = hub.create("project-team", "es", { topic: "App de reservas" });
    await hub.idle(first.sessionId);
    hub.say(first.sessionId, "Muy buenos días. Preséntense, por favor");
    await hub.idle(first.sessionId);

    const intros = hub.state(first.sessionId).transcript.filter((t) => t.intent === "introduce");
    expect(intros.map((t) => t.speaker)).toEqual([
      "bruno",
      "fernanda",
      "diego",
      "valentina",
      "renata",
      "omar",
      "ada",
    ]);
    expect(intros[0]?.text).toContain("funciono con persona-reasoning");

    await hub.end(first.sessionId);
    const notes = store.memory("project-team").map((n) => n.text);
    expect(notes).toHaveLength(7);
    expect(notes).toContain(
      "Bruno funciona con persona-reasoning y se encarga de: Backend: APIs, arquitectura y rendimiento",
    );
    expect(notes.some((n) => n.startsWith("Ada funciona con"))).toBe(true);

    const spy = vi.spyOn(runtime.llm, "streamText");
    const next = hub.create("project-team", "es", { topic: "Sprint 2" });
    await hub.idle(next.sessionId);
    const system = spy.mock.calls[0]?.[0].messages[0]?.content ?? "";
    expect(system).toContain("Memoria del equipo");
    expect(system).toContain("- Bruno funciona con persona-reasoning");
  });

  it("says the memory is pending while a call that just ended is written down", async () => {
    const { hub, runtime } = testStack();
    const { sessionId } = hub.create("project-team", "es", { topic: "Sprint 1" });
    await hub.idle(sessionId);
    expect(hub.memory("project-team").pending).toBe(false);

    // Hold the memory extraction (and only it) until the test lets it go.
    let release = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const real = runtime.llm.streamText.bind(runtime.llm);
    vi.spyOn(runtime.llm, "streamText").mockImplementation((req) => {
      const stream = real(req);
      if (!req.messages[0]?.content.includes(MEMORY_COPY.es.system)) return stream;
      return {
        ...stream,
        textStream: (async function* () {
          await gate;
          yield* stream.textStream;
        })(),
      };
    });

    const ending = hub.end(sessionId);
    await vi.waitFor(() => expect(hub.memory("project-team").pending).toBe(true));
    release();
    await ending;
    expect(hub.memory("project-team").pending).toBe(false);
  });

  it("starts the round from the router", async () => {
    const { hub, runtime, speech } = testStack();
    const api = createAppRouter(hub, runtime, speech).createCaller({});
    const { sessionId } = await api.session.create({
      scenarioId: "project-team",
      language: "en",
      topic: "Booking app",
    });
    await hub.idle(sessionId);
    await api.session.round({ sessionId, round: "intro" });
    await hub.idle(sessionId);
    const intros = hub.state(sessionId).transcript.filter((t) => t.intent === "introduce");
    expect(intros).toHaveLength(7);
    expect(intros[6]?.text).toContain("I'm Ada and I run on persona-reasoning");
  });

  it("lets the user manage the memory through the router", async () => {
    const { hub, runtime, speech } = testStack();
    const api = createAppRouter(hub, runtime, speech).createCaller({});
    const { note } = await api.memory.add({
      scenarioId: "project-team",
      kind: "decision",
      text: "Desplegamos en un plan gratuito",
    });
    expect(note).toMatchObject({ kind: "decision", scenarioId: "project-team" });
    const dup = await api.memory.add({
      scenarioId: "project-team",
      kind: "fact",
      text: "desplegamos en un plan gratuito.",
    });
    expect(dup.note).toBeNull();
    expect((await api.memory.list({ scenarioId: "project-team" })).notes).toHaveLength(1);
    await api.memory.remove({ id: note?.id ?? "" });
    expect(await api.memory.list({ scenarioId: "project-team" })).toEqual({
      notes: [],
      pending: false,
    });
    await api.memory.add({ scenarioId: "project-team", kind: "fact", text: "A" });
    await api.memory.add({ scenarioId: "project-team", kind: "fact", text: "B" });
    expect(await api.memory.clear({ scenarioId: "project-team" })).toEqual({ removed: 2 });
    await expect(api.memory.list({ scenarioId: "nope" })).rejects.toThrow(/unknown scenario/);
    await expect(api.memory.remove({ id: "missing" })).rejects.toThrow(/unknown note/);
  });
});
