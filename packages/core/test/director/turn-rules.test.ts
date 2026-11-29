import type { DirectorDecision } from "@sim/contracts";
import { describe, expect, it, vi } from "vitest";
import { aiTurnsSinceUser, type DirectorContext } from "../../src/director/context.ts";
import { enforceTurnRules } from "../../src/director/turn-rules.ts";
import { sampleScenario, turn } from "../fakes.ts";

const FALLBACK: DirectorDecision = { nextSpeaker: "pm", intent: "ask", reason: "fallback" };
const fallback = vi.fn(() => FALLBACK);
const ask = (nextSpeaker: string, addressing?: string): DirectorDecision => ({
  nextSpeaker,
  addressing,
  intent: "ask",
  reason: "proposed",
});
function ctx(partial: Partial<DirectorContext> = {}): DirectorContext {
  return {
    scenario: sampleScenario(),
    language: "es",
    transcript: [],
    handRaised: false,
    ...partial,
  };
}

describe("aiTurnsSinceUser", () => {
  it("counts AI turns after the last user turn", () => {
    expect(aiTurnsSinceUser([turn("lead"), turn("user"), turn("pm"), turn("hr")])).toBe(2);
  });
});

describe("enforceTurnRules", () => {
  it("1. closes when maxTurns is reached", () => {
    const c = ctx({
      scenario: sampleScenario({ rules: { maxTurns: 2 } }),
      transcript: [turn("lead"), turn("pm")],
    });
    const d = enforceTurnRules(ask("hr"), c, fallback);
    expect(d.intent).toBe("close");
    expect(d.reason).toBe("max_turns");
  });
  it("2. gives the floor to a participant who raised a hand", () => {
    const d = enforceTurnRules(ask("hr"), ctx({ handRaised: true }), fallback);
    expect(d).toMatchObject({
      nextSpeaker: "user",
      intent: "yield_to_user",
      reason: "hand_raised",
    });
  });
  it("3. yields to the participant after maxConsecutiveAiTurns", () => {
    const c = ctx({ transcript: [turn("lead"), turn("pm"), turn("hr")] });
    expect(enforceTurnRules(ask("lead"), c, fallback)).toMatchObject({
      nextSpeaker: "user",
      reason: "user_turn_due",
    });
  });
  it("4. never gives the floor to an observer", () => {
    const c = ctx({ scenario: sampleScenario({ userRole: "observer" }) });
    expect(enforceTurnRules(ask("user"), c, fallback)).toBe(FALLBACK);
  });
  it("5. replaces an unknown speaker", () => {
    expect(enforceTurnRules(ask("ghost"), ctx(), fallback)).toBe(FALLBACK);
  });
  it("6. blocks the same speaker twice in a row unless addressed", () => {
    const c = ctx({ transcript: [turn("pm", "user"), turn("lead", "pm")] });
    expect(enforceTurnRules(ask("lead"), c, fallback)).toBe(FALLBACK);
  });
  it("6. blocks the same speaker even when it addressed itself", () => {
    const c = ctx({ transcript: [turn("pm"), turn("lead", "lead")] });
    expect(enforceTurnRules(ask("lead"), c, fallback)).toBe(FALLBACK);
  });
  it("7. enforces fairness inside the window", () => {
    const c = ctx({
      scenario: sampleScenario({ userRole: "observer" }),
      transcript: [turn("lead"), turn("pm"), turn("lead"), turn("hr"), turn("lead"), turn("pm")],
    });
    expect(enforceTurnRules(ask("lead"), c, fallback)).toBe(FALLBACK);
  });
  it("8. keeps a valid proposal", () => {
    const proposed = ask("pm");
    expect(enforceTurnRules(proposed, ctx({ transcript: [turn("lead")] }), fallback)).toEqual(
      proposed,
    );
  });
});

describe("enforceTurnRules normalization", () => {
  const keep = (d: DirectorDecision, c = ctx({ transcript: [turn("lead")] })) =>
    enforceTurnRules(d, c, fallback);
  it("drops an unknown addressee", () => {
    expect(keep(ask("pm", "ghost")).addressing).toBeUndefined();
  });
  it("drops self-addressing", () => {
    expect(keep(ask("pm", "pm")).addressing).toBeUndefined();
  });
  it("drops addressing the user when the user cannot speak", () => {
    const c = ctx({
      scenario: sampleScenario({ userRole: "observer" }),
      transcript: [turn("lead")],
    });
    expect(keep(ask("pm", "user"), c).addressing).toBeUndefined();
  });
  it("does not let a director close before max_turns", () => {
    expect(keep({ nextSpeaker: "pm", intent: "close", reason: "llm" }).intent).toBe("follow_up");
  });
  it("does not let a persona yield", () => {
    expect(keep({ nextSpeaker: "pm", intent: "yield_to_user", reason: "llm" }).intent).toBe(
      "follow_up",
    );
  });
  it("marks a hand-over to the user as yield_to_user", () => {
    expect(keep(ask("user")).intent).toBe("yield_to_user");
  });
});

describe("audience role", () => {
  const audience = sampleScenario({ userRole: "audience" });
  it("gives the floor when the hand is raised", () => {
    const c = ctx({ scenario: audience, handRaised: true });
    expect(enforceTurnRules(ask("pm"), c, fallback).nextSpeaker).toBe("user");
  });
  it("never forces a user turn", () => {
    const c = ctx({ scenario: audience, transcript: [turn("lead"), turn("pm"), turn("hr")] });
    expect(enforceTurnRules(ask("lead"), c, fallback).nextSpeaker).toBe("lead");
  });
  it("does not hand the floor to the user without a raised hand", () => {
    const c = ctx({ scenario: audience, transcript: [turn("lead")] });
    expect(enforceTurnRules(ask("user"), c, fallback)).toBe(FALLBACK);
  });
});
