import type { SessionEvent, SessionEventInput } from "@sim/contracts";
import { describe, expect, it } from "vitest";
import { threadItems } from "../src/call/thread-items.ts";
import { initialRoom, reduceRoom } from "../src/room/reducer.ts";

const run = (events: SessionEventInput[]) =>
  events.reduce((s, e, i) => reduceRoom(s, { ...e, seq: i + 1 } as SessionEvent), initialRoom);

describe("reduceRoom", () => {
  it("streams a persona turn", () => {
    const s = run([
      { type: "turn.started", turnId: "t1", speaker: "lead", intent: "ask" },
      { type: "turn.delta", turnId: "t1", text: "Ho" },
      { type: "turn.delta", turnId: "t1", text: "la" },
    ]);
    expect(s.speaking).toBe("lead");
    expect(s.turns[0]).toMatchObject({ speaker: "lead", text: "Hola", state: "streaming" });
  });

  it("finishes a turn and frees the stage", () => {
    const s = run([
      { type: "turn.started", turnId: "t1", speaker: "lead", intent: "ask" },
      { type: "turn.ended", turnId: "t1" },
    ]);
    expect(s.speaking).toBeNull();
    expect(s.turns[0]?.state).toBe("done");
  });

  it("marks failed turns", () => {
    const s = run([
      { type: "turn.started", turnId: "t1", speaker: "lead", intent: "ask" },
      { type: "turn.ended", turnId: "t1", error: "503" },
    ]);
    expect(s.turns[0]).toMatchObject({ state: "error", error: "503" });
  });

  it("waits for the user when the director hands over", () => {
    const s = run([
      {
        type: "director.decided",
        decision: { nextSpeaker: "user", intent: "yield_to_user", reason: "x" },
        source: "heuristic",
      },
    ]);
    expect(s.status).toBe("awaiting_user");
    expect(s.decision).toMatchObject({ nextSpeaker: "user", intent: "yield_to_user" });
  });

  it("records the user's words and lowers the hand", () => {
    const s = run([{ type: "hand.raised" }, { type: "user.spoke", turnId: "u1", text: "Hola" }]);
    expect(s.handRaised).toBe(false);
    expect(s.status).toBe("running");
    expect(s.turns[0]).toMatchObject({ speaker: "user", text: "Hola", state: "done" });
  });

  it("ends the session", () => {
    expect(run([{ type: "session.ended", reason: "max_turns" }]).status).toBe("ended");
  });

  it("ignores duplicated or old events after a reconnect", () => {
    const once = run([
      { type: "turn.started", turnId: "t1", speaker: "lead", intent: "ask" },
      { type: "turn.delta", turnId: "t1", text: "Ho" },
    ]);
    const again = reduceRoom(once, { type: "turn.delta", turnId: "t1", text: "Ho", seq: 2 });
    expect(again).toBe(once);
  });

  it("keeps per-turn metrics for the live benchmark table", () => {
    const metrics = { model: "m", ttftMs: 10, durationMs: 100, outputTokens: 5 };
    const s = run([
      { type: "turn.started", turnId: "t1", speaker: "lead", intent: "ask" },
      { type: "turn.ended", turnId: "t1", metrics },
    ]);
    expect(s.turns[0]?.metrics).toEqual(metrics);
  });

  it("streams the final report, then ends", () => {
    const streaming = run([
      { type: "report.delta", text: "## Ve" },
      { type: "report.delta", text: "redicto" },
    ]);
    expect(streaming.status).toBe("reporting");
    expect(streaming.report).toEqual({ text: "## Veredicto", state: "streaming" });

    const done = run([
      { type: "report.delta", text: "## Ok" },
      { type: "report.ended" },
      { type: "session.ended", reason: "closed" },
    ]);
    expect(done.status).toBe("ended");
    expect(done.report).toEqual({ text: "## Ok", state: "done" });
  });

  it("records a failed report", () => {
    const s = run([{ type: "report.ended", error: "quota" }]);
    expect(s.report).toEqual({ text: "", state: "error", error: "quota" });
  });
});

describe("reduceRoom live features", () => {
  const decided = (nextSpeaker: string): SessionEventInput => ({
    type: "director.decided",
    decision: { nextSpeaker, intent: "ask", reason: "x" },
    source: "heuristic",
  });

  it("keeps the mood and the cut of each turn", () => {
    const s = run([
      { type: "turn.started", turnId: "t1", speaker: "lead", intent: "ask" },
      { type: "turn.mood", turnId: "t1", mood: "skeptical" },
      { type: "turn.interrupted", turnId: "t1" },
      { type: "turn.ended", turnId: "t1" },
    ]);
    expect(s.turns[0]).toMatchObject({ mood: "skeptical", interrupted: true, state: "done" });
  });

  it("sets the agenda and marks where it changed in the thread", () => {
    const s = run([
      { type: "topic.changed", topic: "Pagos" },
      { type: "turn.started", turnId: "t1", speaker: "lead", intent: "ask" },
      { type: "turn.ended", turnId: "t1" },
      { type: "topic.changed", topic: "Contratación" },
    ]);
    expect(s.topic).toBe("Contratación");
    expect(s.agenda).toEqual([
      { topic: "Pagos", atTurn: 0 },
      { topic: "Contratación", atTurn: 1 },
    ]);
  });

  it("shows who is thinking until their first words arrive", () => {
    const thinking = run([decided("lead")]);
    expect(thinking.thinking).toBe("lead");
    const started = run([
      decided("lead"),
      { type: "turn.started", turnId: "t1", speaker: "lead", intent: "ask" },
    ]);
    expect(started.thinking).toBe("lead");
    const talking = run([
      decided("lead"),
      { type: "turn.started", turnId: "t1", speaker: "lead", intent: "ask" },
      { type: "turn.delta", turnId: "t1", text: "Hola" },
    ]);
    expect(talking.thinking).toBeNull();
    expect(run([decided("user")]).thinking).toBeNull();
  });

  it("keeps the last six reactions", () => {
    const s = run(
      Array.from({ length: 8 }, (_, i) => ({
        type: "user.reacted" as const,
        reaction: i % 2 ? ("👏" as const) : ("👍" as const),
      })),
    );
    expect(s.reactions).toHaveLength(6);
    expect(s.reactions[0]?.id).toBe(3);
    expect(s.reactions.at(-1)).toEqual({ id: 8, reaction: "👏" });
  });
});

describe("threadItems", () => {
  it("puts each agenda separator before the turn it preceded", () => {
    const turn = (id: string) => ({ id, speaker: "a", text: id, state: "done" as const });
    const items = threadItems(
      [turn("t1"), turn("t2")],
      [
        { topic: "A", atTurn: 0 },
        { topic: "B", atTurn: 2 },
      ],
    );
    expect(items.map((i) => i.key)).toEqual(["topic-0", "t1", "t2", "topic-1"]);
  });
});
