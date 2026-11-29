import type { Language, PersonaDefinition } from "@sim/contracts";

/**
 * Output caps per kind of call, so a free model never runs away with a reply (or burns a
 * provider's daily quota). They leave headroom for reasoning models (GPT-OSS, Nemotron),
 * whose hidden reasoning counts against the same cap: a tight cap would end them empty.
 */
export const OUTPUT_TOKENS = {
  turn: { brief: 400, normal: 600, expansive: 900 },
  director: 300,
  memory: 600,
  report: 1500,
} as const satisfies Record<string, unknown>;

export function turnBudget(persona: Pick<PersonaDefinition, "traits">): number {
  return OUTPUT_TOKENS.turn[persona.traits.verbosity];
}

/** How many recent turns every prompt carries; older ones live in the team memory. */
export const HISTORY_TURNS = 16;

const LOCALE: Record<Language, string> = { es: "es-ES", en: "en-US" };

/** "29 de noviembre de 2026": the date every model is told, from the engine's clock. */
export function longDate(epochMs: number, language: Language): string {
  return new Intl.DateTimeFormat(LOCALE[language], {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(epochMs));
}
