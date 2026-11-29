import {
  type Language,
  type ScenarioDefinition,
  type Speaker,
  type Turn,
  USER,
} from "@sim/contracts";

const USER_LABEL: Record<Language, string> = { es: "Usuario", en: "User" };
const CUT: Record<Language, string> = { es: "(interrumpido)", en: "(interrupted)" };

/** A turn's text as others heard it: interrupted turns say so, so personas can react. */
export function heardText(language: Language, turn: Pick<Turn, "text" | "interrupted">): string {
  return turn.interrupted ? `${turn.text} ${CUT[language]}` : turn.text;
}

/** Display name of a speaker, shared by every prompt so all models see the same labels. */
export function speakerName(scenario: ScenarioDefinition, language: Language, s: Speaker): string {
  return s === USER ? USER_LABEL[language] : (scenario.cast.find((p) => p.id === s)?.name ?? s);
}

/** "Name: text" lines for the last `max` turns. */
export function transcriptLines(
  scenario: ScenarioDefinition,
  language: Language,
  transcript: readonly Turn[],
  max = 30,
): string {
  return transcript
    .slice(-max)
    .map((t) => `${speakerName(scenario, language, t.speaker)}: ${heardText(language, t)}`)
    .join("\n");
}
