import {
  type DirectorDecision,
  type Language,
  type PersonaDefinition,
  type ScenarioDefinition,
  type Speaker,
  type Turn,
  type TurnIntent,
  USER,
} from "@sim/contracts";
import type { ChatMessage } from "../ports.ts";

interface Copy {
  rules: string;
  scenario: string;
  you: string;
  role: string;
  tone: string;
  verbosity: Record<PersonaDefinition["traits"]["verbosity"], string>;
  assertiveness: string;
  register: string;
  stance: string;
  quirks: string;
  language: string;
  intents: Record<TurnIntent, string>;
  addressing: string;
  userLabel: string;
}

/** The only place where fixed prompt wording lives. */
export const COPY: Record<Language, Copy> = {
  es: {
    rules:
      "Estás en una simulación con varios participantes. Habla solo como tu personaje, en una única intervención natural y breve. No antepongas tu nombre ni narres acciones de otros.",
    scenario: "Escenario",
    you: "Tu personaje",
    role: "Rol",
    tone: "Tono",
    verbosity: {
      brief: "Sé muy conciso.",
      normal: "Extensión moderada.",
      expansive: "Puedes extenderte.",
    },
    assertiveness: "Asertividad (1-5)",
    register: "Registro y modismos",
    stance: "Postura",
    quirks: "Muletillas o rasgos",
    language: "Responde exclusivamente en español.",
    intents: {
      ask: "Haz una pregunta.",
      rebut: "Replica o matiza lo último que se dijo.",
      interrupt: "Interrumpe con educación pero con firmeza.",
      follow_up: "Profundiza en la respuesta anterior.",
      yield_to_user: "Cede la palabra.",
      close: "Cierra la sesión con una conclusión breve.",
    },
    addressing: "Dirígete a",
    userLabel: "Usuario",
  },
  en: {
    rules:
      "You are in a multi-party simulation. Speak only as your character, in a single natural, short contribution. Do not prefix your name or narrate other people's actions.",
    scenario: "Scenario",
    you: "Your character",
    role: "Role",
    tone: "Tone",
    verbosity: {
      brief: "Be very concise.",
      normal: "Moderate length.",
      expansive: "You may elaborate.",
    },
    assertiveness: "Assertiveness (1-5)",
    register: "Register and idioms",
    stance: "Stance",
    quirks: "Verbal quirks",
    language: "Respond exclusively in English.",
    intents: {
      ask: "Ask a question.",
      rebut: "Rebut or qualify the last point.",
      interrupt: "Interrupt politely but firmly.",
      follow_up: "Dig deeper into the previous answer.",
      yield_to_user: "Hand the floor over.",
      close: "Close the session with a brief conclusion.",
    },
    addressing: "Address",
    userLabel: "User",
  },
};

export interface ComposePromptInput {
  scenario: ScenarioDefinition;
  persona: PersonaDefinition;
  language: Language;
  decision: DirectorDecision;
  transcript: readonly Turn[];
  maxTranscriptTurns?: number;
}

export function composePrompt(input: ComposePromptInput): ChatMessage[] {
  const { scenario, persona, language, decision, transcript, maxTranscriptTurns = 20 } = input;
  const copy = COPY[language];
  const nameOf = (s: Speaker) =>
    s === USER ? copy.userLabel : (scenario.cast.find((p) => p.id === s)?.name ?? s);

  const t = persona.traits;
  const personaLines = [
    `${copy.you}: ${persona.name}`,
    `${copy.role}: ${persona.role[language]}`,
    `${copy.tone}: ${t.tone}. ${copy.verbosity[t.verbosity]}`,
    `${copy.assertiveness}: ${t.assertiveness}`,
    t.register && `${copy.register}: ${t.register}`,
    t.stance && `${copy.stance}: ${t.stance}`,
    t.quirks?.length && `${copy.quirks}: ${t.quirks.join(", ")}`,
  ].filter(Boolean);

  const turnLine = [
    copy.intents[decision.intent],
    decision.addressing && `${copy.addressing}: ${nameOf(decision.addressing)}.`,
  ]
    .filter(Boolean)
    .join(" ");

  const system = [
    copy.rules,
    `${copy.scenario}: ${scenario.title[language]}\n${scenario.premise[language]}`,
    personaLines.join("\n"),
    copy.language,
    turnLine,
  ].join("\n\n");

  const history: ChatMessage[] = transcript
    .slice(-maxTranscriptTurns)
    .map((turn) =>
      turn.speaker === persona.id
        ? { role: "assistant", content: turn.text }
        : { role: "user", content: `${nameOf(turn.speaker)}: ${turn.text}` },
    );
  return [{ role: "system", content: system }, ...history];
}
