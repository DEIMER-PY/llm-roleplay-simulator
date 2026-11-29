import {
  type DirectorDecision,
  type Language,
  MOODS,
  type PersonaDefinition,
  type Reaction,
  type ScenarioDefinition,
  type Speaker,
  type Turn,
  type TurnIntent,
} from "@sim/contracts";
import { HISTORY_TURNS } from "../llm/budgets.ts";
import type { ChatMessage } from "../ports.ts";
import { heardText, speakerName } from "./transcript.ts";

interface Copy {
  rules: string;
  liveRules: string;
  scenario: string;
  topic: string;
  memory: string;
  model: string;
  you: string;
  role: string;
  tone: string;
  verbosity: Record<PersonaDefinition["traits"]["verbosity"], string>;
  assertiveness: string;
  register: string;
  stance: string;
  quirks: string;
  language: string;
  moodRule: string;
  reacted: string;
  intents: Record<TurnIntent, string>;
  addressing: string;
  today: string;
  rigor: string;
  /** Stands in for the conversation when nobody has spoken yet (APIs need one message). */
  opening: string;
}

/** The only place where fixed prompt wording lives. */
export const COPY: Record<Language, Copy> = {
  es: {
    rules:
      "Estás en una simulación con varios participantes. Habla solo como tu personaje, en una única intervención natural y breve. No antepongas tu nombre ni narres acciones de otros.",
    liveRules:
      "Es una reunión en vivo: nombra a quien respondes, reacciona a la idea concreta que dijo, no repitas lo que ya se dijo, usa tus muletillas con moderación y no pases de 3 frases salvo que tu extensión lo permita. Si el usuario propone un tema nuevo o redirige la charla, adóptalo con naturalidad. Si te interrumpieron, puedes reaccionar a ello.",
    scenario: "Escenario",
    topic: "Tema de hoy",
    memory: "Memoria del equipo (reuniones anteriores)",
    model: "Funcionas con el modelo",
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
    moodRule: `Empieza SIEMPRE con una etiqueta de ánimo [[mood:X]], donde X es uno de: ${MOODS.join(", ")}. Elige el que refleje cómo se siente tu personaje ahora. Después, tu intervención.`,
    reacted: "El usuario acaba de reaccionar con",
    intents: {
      ask: "Haz una pregunta.",
      rebut: "Replica o matiza lo último que se dijo.",
      interrupt: "Interrumpe con educación pero con firmeza.",
      follow_up: "Profundiza en la respuesta anterior.",
      yield_to_user: "Cede la palabra.",
      close: "Cierra la sesión con una conclusión breve.",
      introduce:
        "Preséntate al equipo: tu nombre, el modelo con el que funcionas, tus fortalezas y el rol que te gustaría asumir (puedes proponer otro distinto al tuyo si encaja mejor).",
    },
    addressing: "Dirígete a",
    today: "Fecha de hoy",
    rigor:
      "Rigor: no inventes cifras, porcentajes, estudios, informes, versiones, benchmarks ni fuentes, tampoco datos internos del equipo que nadie haya dicho en esta reunión; si hace falta un dato, pregúntalo o propón medirlo. Si citas datos o documentación reales, usa solo lo que sepas con certeza, di de qué año es y prefiere documentación oficial lo más reciente posible respecto a la fecha de hoy. Si lo que sabes puede estar desactualizado, dilo en una frase en vez de presentarlo como actual.",
    opening: "(Empieza la reunión. Toma la palabra.)",
  },
  en: {
    rules:
      "You are in a multi-party simulation. Speak only as your character, in a single natural, short contribution. Do not prefix your name or narrate other people's actions.",
    liveRules:
      "This is a live meeting: name who you are answering, react to the specific idea they said, don't repeat what was already said, use your verbal quirks sparingly and stay within 3 sentences unless your length allows more. If the user proposes a new topic or steers the talk, follow it naturally. If you were interrupted, you may react to it.",
    scenario: "Scenario",
    topic: "Today's topic",
    memory: "Team memory (previous meetings)",
    model: "You run on the model",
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
    moodRule: `ALWAYS start with a mood tag [[mood:X]], where X is one of: ${MOODS.join(", ")}. Pick the one that reflects how your character feels right now. Then your contribution.`,
    reacted: "The user just reacted with",
    intents: {
      ask: "Ask a question.",
      rebut: "Rebut or qualify the last point.",
      interrupt: "Interrupt politely but firmly.",
      follow_up: "Dig deeper into the previous answer.",
      yield_to_user: "Hand the floor over.",
      close: "Close the session with a brief conclusion.",
      introduce:
        "Introduce yourself to the team: your name, the model you run on, your strengths and the role you would like to take on (you may propose a different one if it fits better).",
    },
    addressing: "Address",
    today: "Today's date",
    rigor:
      "Rigor: never invent figures, percentages, studies, reports, versions, benchmarks or sources, nor internal team data nobody has said in this meeting; if a number is needed, ask for it or propose measuring it. When you cite real data or documentation, use only what you know for sure, say which year it is from and prefer official documentation that is as recent as possible relative to today's date. If what you know may be outdated, say so in one sentence instead of presenting it as current.",
    opening: "(The meeting starts. You have the floor.)",
  },
};

export interface ComposePromptInput {
  scenario: ScenarioDefinition;
  persona: PersonaDefinition;
  language: Language;
  decision: DirectorDecision;
  transcript: readonly Turn[];
  maxTranscriptTurns?: number;
  /** Today's agenda, when the user set one. */
  topic?: string;
  /** The user's latest reaction, shown to this speaker only. */
  reaction?: Reaction;
  /** What the team remembers from previous meetings of this scenario. */
  memory?: readonly string[];
  /** Today's date as the models should read it (see longDate). */
  today?: string;
  /** The concrete model behind this persona, when it may say it (introductions, benchmarks). */
  modelLabel?: string;
}

export function composePrompt(input: ComposePromptInput): ChatMessage[] {
  const {
    scenario,
    persona,
    language,
    decision,
    transcript,
    maxTranscriptTurns = HISTORY_TURNS,
    topic,
    reaction,
    memory = [],
    modelLabel,
    today,
  } = input;
  const copy = COPY[language];
  const nameOf = (s: Speaker) => speakerName(scenario, language, s);

  const t = persona.traits;
  const personaLines = [
    `${copy.you}: ${persona.name}`,
    `${copy.role}: ${persona.role[language]}`,
    `${copy.tone}: ${t.tone}. ${copy.verbosity[t.verbosity]}`,
    `${copy.assertiveness}: ${t.assertiveness}`,
    t.register && `${copy.register}: ${t.register}`,
    t.stance && `${copy.stance}: ${t.stance}`,
    t.quirks?.length && `${copy.quirks}: ${t.quirks.join(", ")}`,
    modelLabel && `${copy.model}: ${modelLabel}`,
  ].filter(Boolean);

  const turnLine = [
    copy.intents[decision.intent],
    decision.addressing && `${copy.addressing}: ${nameOf(decision.addressing)}.`,
  ]
    .filter(Boolean)
    .join(" ");

  const system = [
    `${copy.rules} ${copy.liveRules}`,
    `${copy.scenario}: ${scenario.title[language]}\n${scenario.premise[language]}`,
    today && `${copy.today}: ${today}. ${copy.rigor}`,
    topic && `${copy.topic}: ${topic}`,
    memory.length > 0 && `${copy.memory}:\n${memory.map((m) => `- ${m}`).join("\n")}`,
    personaLines.join("\n"),
    copy.language,
    copy.moodRule,
    reaction && `${copy.reacted} ${reaction}`,
    turnLine,
  ]
    .filter(Boolean)
    .join("\n\n");

  const history: ChatMessage[] = transcript
    .slice(-maxTranscriptTurns)
    .map((turn) =>
      turn.speaker === persona.id
        ? { role: "assistant", content: heardText(language, turn) }
        : { role: "user", content: `${nameOf(turn.speaker)}: ${heardText(language, turn)}` },
    );
  // Chat APIs reject a request with no conversation turn, which the very first speaker has.
  const turns: ChatMessage[] =
    history.length > 0 ? history : [{ role: "user", content: copy.opening }];
  return [{ role: "system", content: system }, ...turns];
}
