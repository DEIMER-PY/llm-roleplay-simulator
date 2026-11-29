import type { SessionEvent, SessionEventInput } from "@sim/contracts";
import { describe, expect, it } from "vitest";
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
