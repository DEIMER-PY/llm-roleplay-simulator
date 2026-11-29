import type { DirectorDecision, Turn } from "@sim/contracts";
import { describe, expect, it } from "vitest";
import { COPY, composePrompt } from "../../src/prompt/composer.ts";
import { persona, sampleScenario, turn } from "../fakes.ts";

const lead = persona("lead", "Lucía");
const scenario = sampleScenario({ cast: [lead, persona("pm", "Pablo")] });
const decision: DirectorDecision = { nextSpeaker: "lead", intent: "ask", reason: "x" };
const compose = (over: Partial<Parameters<typeof composePrompt>[0]> = {}) =>
  composePrompt({ scenario, persona: lead, language: "es", decision, transcript: [], ...over });

describe("composePrompt", () => {
  it("builds one layered system message in Spanish", () => {
    const [system] = compose();
    expect(system?.role).toBe("system");
    const c = system?.content ?? "";
    const order = [
      "Entrevista para backend senior",
      "Lucía",
      "Responde exclusivamente en español.",
    ];
    const idx = order.map((s) => c.indexOf(s));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });
  it("anchors the models to today's date and asks for current, sourced facts", () => {
    const c = compose({ today: "29 de noviembre de 2026" })[0]?.content ?? "";
    expect(c).toContain("Fecha de hoy: 29 de noviembre de 2026.");
    expect(c).toContain(COPY.es.rigor);
    expect(compose()[0]?.content).not.toContain(COPY.es.rigor);
  });
  it("gives the first speaker a turn to answer, since chat APIs reject an empty one", () => {
    const msgs = compose();
    expect(msgs).toHaveLength(2);
    expect(msgs[1]).toEqual({ role: "user", content: COPY.es.opening });
  });
  it("switches language", () => {
    const c = compose({ language: "en" })[0]?.content ?? "";
    expect(c).toContain("Respond exclusively in English.");
    expect(c).toContain("Senior backend interview");
  });
  it("maps own turns to assistant and others to named user messages", () => {
    const transcript = [turn("lead", undefined, "Hola"), turn("pm", undefined, "Buenas")];
    expect(compose({ transcript }).slice(1)).toEqual([
      { role: "assistant", content: "Hola" },
      { role: "user", content: "Pablo: Buenas" },
    ]);
  });
  it("labels the human participant", () => {
    const msgs = compose({ transcript: [turn("user", undefined, "Listo")] });
    expect(msgs[1]).toEqual({ role: "user", content: "Usuario: Listo" });
  });
  it("trims the transcript", () => {
    const transcript: Turn[] = Array.from({ length: 30 }, () => turn("pm"));
    expect(compose({ transcript, maxTranscriptTurns: 20 })).toHaveLength(21);
  });
  it("describes an interruption aimed at another persona", () => {
    const c =
      compose({
        decision: { nextSpeaker: "lead", addressing: "pm", intent: "interrupt", reason: "" },
      })[0]?.content ?? "";
    expect(c).toContain("Pablo");
    expect(c).toContain(COPY.es.intents.interrupt);
  });
});

describe("longDate", () => {
  it("formats the date the models are told", async () => {
    const { longDate } = await import("../../src/llm/budgets.ts");
    const noon = new Date(2026, 10, 29, 12).getTime();
    expect(longDate(noon, "es")).toBe("29 de noviembre de 2026");
    expect(longDate(noon, "en")).toBe("November 29, 2026");
  });
});
