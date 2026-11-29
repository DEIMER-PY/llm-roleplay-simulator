import { describe, expect, it } from "vitest";
import { ScenarioDefinitionSchema } from "../src/index.ts";
import { persona, scenarioInput } from "./fixtures.ts";

describe("ScenarioDefinitionSchema", () => {
  it("applies rule defaults", () => {
    const s = ScenarioDefinitionSchema.parse(scenarioInput());
    expect(s.rules).toEqual({ maxTurns: 40, maxConsecutiveAiTurns: 3, fairnessWindow: 6 });
  });
  it("rejects a cast of 1 and of 9", () => {
    expect(ScenarioDefinitionSchema.safeParse(scenarioInput([persona("a")])).success).toBe(false);
    const nine = ["a", "b", "c", "d", "e", "f", "g", "h", "i"].map((id) => persona(id));
    expect(ScenarioDefinitionSchema.safeParse(scenarioInput(nine)).success).toBe(false);
  });
  it("rejects duplicate persona ids", () => {
    const r = ScenarioDefinitionSchema.safeParse(scenarioInput([persona("a"), persona("a")]));
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain("duplicate persona id");
  });
  it("rejects empty languages", () => {
    const r = ScenarioDefinitionSchema.safeParse({ ...scenarioInput(), languages: [] });
    expect(r.success).toBe(false);
  });
  it("accepts the audience role", () => {
    const r = ScenarioDefinitionSchema.safeParse({ ...scenarioInput(), userRole: "audience" });
    expect(r.success).toBe(true);
  });
});
