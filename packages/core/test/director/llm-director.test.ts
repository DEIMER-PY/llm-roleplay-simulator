import { describe, expect, it } from "vitest";
import type { DirectorContext } from "../../src/director/context.ts";
import { LlmDirector, parseDirectorReply } from "../../src/director/llm-director.ts";
import { FakeLlm, sampleScenario, turn } from "../fakes.ts";

const ctx: DirectorContext = {
  scenario: sampleScenario(),
  language: "es",
  transcript: [turn("lead", undefined, "¿Cómo escalarías esto?")],
  handRaised: false,
};
const model = { kind: "combo" as const, id: "director" };

describe("parseDirectorReply", () => {
  it("extracts JSON from prose or code fences", () => {
    const reply = 'Claro:\n```json\n{"nextSpeaker":"pm","intent":"ask","reason":"r"}\n```';
    expect(parseDirectorReply(reply)).toEqual({ nextSpeaker: "pm", intent: "ask", reason: "r" });
  });
  it("rejects replies without a valid decision", () => {
    expect(() => parseDirectorReply("no sé")).toThrow();
    expect(() => parseDirectorReply('{"nextSpeaker":"pm","intent":"dance"}')).toThrow();
  });
});

describe("LlmDirector", () => {
  it("asks the model and parses its decision", async () => {
    const llm = new FakeLlm({
      director: [['{"nextSpeaker":', '"hr","intent":"rebut","addressing":"lead","reason":"x"}']],
    });
    const decision = await new LlmDirector(llm, model).decide(ctx);
    expect(decision).toMatchObject({ nextSpeaker: "hr", intent: "rebut", addressing: "lead" });
    const prompt = llm.calls[0]?.messages.map((m) => m.content).join("\n") ?? "";
    for (const id of ["lead", "pm", "hr", "user"]) expect(prompt).toContain(id);
    expect(prompt).toContain("¿Cómo escalarías esto?");
  });
});
