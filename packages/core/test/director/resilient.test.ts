import type { DirectorDecision } from "@sim/contracts";
import { describe, expect, it } from "vitest";
import type { DirectorContext } from "../../src/director/context.ts";
import { HeuristicDirector } from "../../src/director/heuristic.ts";
import { ResilientDirector } from "../../src/director/resilient.ts";
import { sampleScenario, turn } from "../fakes.ts";

const ctx: DirectorContext = {
  scenario: sampleScenario(),
  language: "es",
  transcript: [turn("lead")],
  handRaised: false,
};
const primary = (impl: () => Promise<DirectorDecision>) => ({ decide: impl });

describe("ResilientDirector", () => {
  it("uses a valid primary decision", async () => {
    const d = new ResilientDirector(
      primary(async () => ({ nextSpeaker: "pm", intent: "ask", reason: "llm" })),
      new HeuristicDirector(),
    );
    expect(await d.decide(ctx)).toMatchObject({ source: "llm", decision: { nextSpeaker: "pm" } });
  });
  it("falls back when the primary throws", async () => {
    const d = new ResilientDirector(
      primary(async () => {
        throw new Error("429");
      }),
      new HeuristicDirector(),
    );
    expect(await d.decide(ctx)).toMatchObject({
      source: "heuristic",
      decision: { nextSpeaker: "pm" },
    });
  });
  it("repairs an unknown speaker through the rules", async () => {
    const d = new ResilientDirector(
      primary(async () => ({ nextSpeaker: "ghost", intent: "ask", reason: "llm" })),
      new HeuristicDirector(),
    );
    expect(await d.decide(ctx)).toMatchObject({ source: "llm", decision: { nextSpeaker: "pm" } });
  });
});
