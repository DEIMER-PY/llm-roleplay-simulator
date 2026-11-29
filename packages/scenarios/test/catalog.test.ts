import { GEMINI_VOICES, type GeminiVoice, ScenarioDefinitionSchema } from "@sim/contracts";
import { describe, expect, it } from "vitest";
import { findScenario, scenarios } from "../src/index.ts";

describe("scenario catalog", () => {
  it("contains only valid definitions", () => {
    for (const s of scenarios) expect(ScenarioDefinitionSchema.safeParse(s).success).toBe(true);
  });

  it("has unique ids", () => {
    const ids = scenarios.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("covers every scenario kind", () => {
    expect(new Set(scenarios.map((s) => s.kind))).toEqual(
      new Set(["panel", "debate", "immersion", "benchmark", "meeting"]),
    );
  });

  it("supports Spanish and English everywhere", () => {
    for (const s of scenarios) expect(s.languages).toEqual(expect.arrayContaining(["es", "en"]));
  });

  it("uses concrete models (not combos) in benchmarks", () => {
    for (const s of scenarios.filter((x) => x.kind === "benchmark")) {
      expect(s.cast.every((p) => p.model.kind === "model")).toBe(true);
      expect(new Set(s.cast.map((p) => p.model.id)).size).toBe(s.cast.length);
    }
  });

  it("gives every persona an emblem and a stack for their profile card", () => {
    for (const sc of scenarios) {
      for (const p of sc.cast) {
        expect(p.emblem, `${sc.id}/${p.id}`).toBeDefined();
        expect(p.stack?.length, `${sc.id}/${p.id}`).toBeGreaterThan(0);
      }
    }
  });

  it("casts a Gemini voice of the persona's gender, never twice in one room", () => {
    for (const sc of scenarios) {
      const cast = sc.cast.map((p) => p.voice?.gemini);
      for (const p of sc.cast) {
        const g = p.voice?.gemini;
        expect(g, `${sc.id}/${p.id}`).toBeDefined();
        expect(GEMINI_VOICES[g as GeminiVoice].gender, `${sc.id}/${p.id}`).toBe(p.voice?.gender);
      }
      expect(new Set(cast).size, sc.id).toBe(cast.length);
    }
  });

  it("gives every persona an explicit, distinct avatar within its scenario", () => {
    for (const s of scenarios) {
      expect(s.cast.every((p) => p.avatar?.hair && p.avatar.skin !== undefined)).toBe(true);
      const looks = s.cast.map((p) => JSON.stringify(p.avatar));
      expect(new Set(looks).size).toBe(looks.length);
    }
  });

  it("asks for the agenda in the open meeting", () => {
    const meeting = findScenario("open-meeting");
    expect(meeting).toMatchObject({ kind: "meeting", report: "minutes", topicRequired: true });
  });

  it("staffs the project team with every role the user orchestrates", () => {
    const team = findScenario("project-team");
    expect(team).toMatchObject({ kind: "meeting", userRole: "participant", topicRequired: true });
    const roles = team?.cast.map((p) => p.role.en.split(":")[0]);
    expect(roles).toEqual([
      "Backend",
      "Frontend",
      "Data",
      "QA",
      "Quality reviewer",
      "DevOps",
      "AI",
    ]);
  });

  it("finds by id", () => {
    expect(findScenario("tech-panel")?.kind).toBe("panel");
    expect(findScenario("nope")).toBeUndefined();
  });
});
