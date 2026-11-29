import type { Turn } from "@sim/contracts";
import { describe, expect, it } from "vitest";
import type { DirectorContext } from "../../src/director/context.ts";
import { HeuristicDirector, pickHeuristic } from "../../src/director/heuristic.ts";
import { persona, sampleScenario, turn } from "../fakes.ts";

const ctx = (transcript: Turn[], scenario = sampleScenario()): DirectorContext => ({
  scenario,
  language: "es",
  transcript,
  handRaised: false,
});

describe("pickHeuristic", () => {
  it("starts with the first cast member", () => {
    expect(pickHeuristic(ctx([])).nextSpeaker).toBe("lead");
  });
  it("picks whoever spoke longest ago", () => {
    expect(pickHeuristic(ctx([turn("lead"), turn("pm")])).nextSpeaker).toBe("hr");
  });
  it("follows up after the user", () => {
    const d = pickHeuristic(ctx([turn("lead"), turn("pm"), turn("hr"), turn("user")]));
    expect(d).toMatchObject({ nextSpeaker: "lead", intent: "follow_up", addressing: "user" });
  });
  it("alternates a cast of two without deadlock", async () => {
    const scenario = sampleScenario({
      userRole: "observer",
      cast: [persona("a"), persona("b")],
    });
    const transcript: Turn[] = [];
    const director = new HeuristicDirector();
    for (let i = 0; i < 10; i++) {
      const d = await director.decide(ctx(transcript, scenario));
      transcript.push(turn(d.nextSpeaker, d.addressing));
    }
    expect(transcript.map((t) => t.speaker).join("")).toBe("ababababab");
  });
});
