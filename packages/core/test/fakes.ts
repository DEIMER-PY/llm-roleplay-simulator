import {
  type PersonaDefinition,
  type ScenarioDefinition,
  ScenarioDefinitionSchema,
  type Speaker,
  type Turn,
} from "@sim/contracts";

export function persona(id: string, name = id.toUpperCase()): PersonaDefinition {
  return {
    id,
    name,
    role: { es: `rol ${id}`, en: `role ${id}` },
    traits: { tone: "directo", verbosity: "normal", assertiveness: 3 },
    model: { kind: "combo", id: "persona-fast" },
    color: "#112233",
  };
}

export function sampleScenario(
  overrides: Partial<Omit<ScenarioDefinition, "rules">> & {
    rules?: Partial<ScenarioDefinition["rules"]>;
  } = {},
): ScenarioDefinition {
  const { rules, ...rest } = overrides;
  return ScenarioDefinitionSchema.parse({
    id: "panel-demo",
    kind: "panel",
    title: { es: "Panel técnico", en: "Technical panel" },
    premise: { es: "Entrevista para backend senior", en: "Senior backend interview" },
    languages: ["es", "en"],
    userRole: "participant",
    cast: [persona("lead"), persona("pm"), persona("hr")],
    report: "evaluation",
    rules: rules ?? {},
    ...rest,
  });
}

let n = 0;
export function turn(speaker: Speaker, addressing?: Speaker, text = "..."): Turn {
  n += 1;
  return { id: `t${n}`, speaker, addressing, intent: "ask", text, startedAt: n, endedAt: n };
}
