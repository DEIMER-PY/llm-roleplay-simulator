import type { PersonaDefinition } from "../src/index.ts";

export function persona(id: string, overrides: Partial<PersonaDefinition> = {}): PersonaDefinition {
  return {
    id,
    name: `${id} name`,
    role: { es: `rol ${id}`, en: `role ${id}` },
    traits: { tone: "neutral", verbosity: "normal", assertiveness: 3 },
    model: { kind: "combo", id: "persona-fast" },
    color: "#112233",
    ...overrides,
  };
}

export function scenarioInput(cast: unknown[] = [persona("lead"), persona("pm")]) {
  return {
    id: "panel-demo",
    kind: "panel",
    title: { es: "Panel", en: "Panel" },
    premise: { es: "Entrevista", en: "Interview" },
    languages: ["es", "en"],
    userRole: "participant",
    cast,
    report: "evaluation",
  };
}
