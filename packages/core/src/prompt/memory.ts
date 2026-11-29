import {
  type Language,
  MEMORY_EXTRACT_MAX,
  type MemoryNoteInput,
  MemoryNoteInputSchema,
  type ScenarioDefinition,
  type Turn,
} from "@sim/contracts";
import type { ChatMessage } from "../ports.ts";
import { COPY } from "./composer.ts";
import { transcriptLines } from "./transcript.ts";

interface MemoryCopy {
  system: string;
  known: string;
  transcript: string;
}

/** Fixed wording for extracting team memory from a finished call. */
export const MEMORY_COPY: Record<Language, MemoryCopy> = {
  es: {
    system: `Extraes la memoria de un equipo a partir de una reunión. Devuelve SOLO un array JSON de hasta ${MEMORY_EXTRACT_MAX} objetos {"kind","text"}, donde kind es "member" (quién es quién y con qué modelo funciona), "role" (quién asume qué responsabilidad), "decision" (acuerdos) o "fact" (datos útiles para próximas reuniones). Frases breves y concretas, sin repetir lo que ya se sabe.`,
    known: "Ya se sabe",
    transcript: "Reunión",
  },
  en: {
    system: `You extract a team's memory from a meeting. Return ONLY a JSON array of up to ${MEMORY_EXTRACT_MAX} objects {"kind","text"}, where kind is "member" (who is who and which model they run on), "role" (who owns which responsibility), "decision" (agreements) or "fact" (useful facts for future meetings). Short, concrete sentences, without repeating what is already known.`,
    known: "Already known",
    transcript: "Meeting",
  },
};

export function composeMemoryPrompt(input: {
  scenario: ScenarioDefinition;
  language: Language;
  transcript: readonly Turn[];
  /** Notes already stored, so the model does not repeat them. */
  known: readonly string[];
}): ChatMessage[] {
  const { scenario, language, transcript, known } = input;
  const copy = MEMORY_COPY[language];
  const parts = [
    `${scenario.title[language]}\n${scenario.premise[language]}`,
    known.length > 0 && `${copy.known}:\n${known.map((k) => `- ${k}`).join("\n")}`,
    `${copy.transcript}:\n${transcriptLines(scenario, language, transcript, 60)}`,
  ].filter(Boolean);
  return [
    { role: "system", content: `${copy.system}\n\n${COPY[language].language}` },
    { role: "user", content: parts.join("\n\n") },
  ];
}

/** Notes from the first JSON array in a model reply; invalid entries are dropped. */
export function parseMemoryNotes(reply: string): MemoryNoteInput[] {
  const start = reply.indexOf("[");
  const end = reply.lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(reply.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((item) => {
      const note = MemoryNoteInputSchema.safeParse(item);
      return note.success ? [note.data] : [];
    })
    .slice(0, MEMORY_EXTRACT_MAX);
}
