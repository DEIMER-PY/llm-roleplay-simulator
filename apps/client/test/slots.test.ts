import { ScenarioDefinitionSchema } from "@sim/contracts";
import { describe, expect, it } from "vitest";
import { modelSlots, suggest } from "../src/settings/slots.ts";

const persona = (id: string, model: string) => ({
  id,
  name: id.toUpperCase(),
  role: { es: "r", en: "r" },
  traits: { tone: "x", verbosity: "normal", assertiveness: 3 },
  model: { kind: "model", id: model },
  color: "#123456",
});

const scenario = ScenarioDefinitionSchema.parse({
  id: "s",
  kind: "panel",
  title: { es: "t", en: "t" },
  premise: { es: "p", en: "p" },
  languages: ["es"],
  userRole: "participant",
  cast: [persona("a", "persona-fast"), persona("b", "x/y:free")],
  report: "evaluation",
});

describe("modelSlots", () => {
  it("lists director, reporter and each persona model once, with its users", () => {
    expect(modelSlots([scenario, scenario], { director: "Dir", reporter: "Rep" })).toEqual([
      { id: "persona-fast", users: ["Dir", "A"] },
      { id: "persona-reasoning", users: ["Rep"] },
      { id: "x/y:free", users: ["B"] },
    ]);
  });
});

describe("suggest", () => {
  const models = ["meta-llama/llama-3.3-70b:free", "llama-3.1-8b", "qwen/qwen3-32b", "llama3"];
  it("matches every typed word, shortest first", () => {
    expect(suggest(models, "llama")).toEqual([
      "llama3",
      "llama-3.1-8b",
      "meta-llama/llama-3.3-70b:free",
    ]);
    expect(suggest(models, "llama free")).toEqual(["meta-llama/llama-3.3-70b:free"]);
    expect(suggest(models, "  ")).toEqual([]);
  });
});
