import {
  type DirectorDecision,
  DirectorDecisionSchema,
  type Language,
  type ModelRef,
  TurnIntentSchema,
  USER,
} from "@sim/contracts";
import { OUTPUT_TOKENS } from "../llm/budgets.ts";
import { collectText } from "../llm/collect.ts";
import type { ChatMessage, DirectorPolicy, LlmPort } from "../ports.ts";
import { transcriptLines } from "../prompt/transcript.ts";
import type { DirectorContext } from "./context.ts";

const COPY: Record<
  Language,
  { system: string; cast: string; user: string; transcript: string; topic: string; memory: string }
> = {
  es: {
    system:
      "Eres el director invisible de una simulación con varios personajes. Decide quién habla a continuación para que la conversación sea natural, dinámica y fiel al escenario: alterna voces, provoca réplicas entre posturas opuestas y evita monólogos. No escribas diálogo. Responde SOLO con un objeto JSON con las claves nextSpeaker (un id), addressing (id opcional al que se dirige), intent y reason (breve).",
    cast: "Participantes (id: nombre, rol, postura)",
    user: "user: la persona humana (puede hablar cuando le cedes la palabra)",
    transcript: "Conversación reciente",
    topic: "Tema de hoy (prioritario)",
    memory: "Memoria del equipo",
  },
  en: {
    system:
      "You are the invisible director of a multi-character simulation. Decide who speaks next so the conversation feels natural, dynamic and true to the scenario: alternate voices, spark rebuttals between opposing views and avoid monologues. Do not write dialogue. Reply ONLY with a JSON object with keys nextSpeaker (an id), addressing (optional id being addressed), intent and reason (short).",
    cast: "Participants (id: name, role, stance)",
    user: "user: the human (may speak when you hand them the floor)",
    transcript: "Recent conversation",
    topic: "Today's topic (takes priority)",
    memory: "Team memory",
  },
};

/** Extracts and validates the first JSON object in a model reply (prose and code fences allowed). */
export function parseDirectorReply(reply: string): DirectorDecision {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("director reply has no JSON object");
  return DirectorDecisionSchema.parse(JSON.parse(reply.slice(start, end + 1)));
}

/**
 * Director backed by a (cheap, fast) model. Any failure — network, quota, malformed JSON —
 * throws, so ResilientDirector falls back to the heuristic one.
 */
export class LlmDirector implements DirectorPolicy {
  constructor(
    private readonly llm: LlmPort,
    private readonly model: ModelRef,
  ) {}

  async decide(ctx: DirectorContext): Promise<DirectorDecision> {
    const reply = await collectText(
      this.llm.streamText({
        model: this.model,
        messages: directorPrompt(ctx),
        maxOutputTokens: OUTPUT_TOKENS.director,
      }),
    );
    return parseDirectorReply(reply);
  }
}

function directorPrompt(ctx: DirectorContext): ChatMessage[] {
  const { scenario, language, transcript } = ctx;
  const copy = COPY[language];
  const cast = scenario.cast.map(
    (p) =>
      `- ${p.id}: ${p.name}, ${p.role[language]}${p.traits.stance ? `, ${p.traits.stance}` : ""}`,
  );
  if (scenario.userRole !== "observer") cast.push(`- ${USER}: ${copy.user}`);
  const user = [
    `${scenario.title[language]}\n${scenario.premise[language]}`,
    ctx.topic && `${copy.topic}: ${ctx.topic}`,
    ctx.memory?.length && `${copy.memory}:\n${ctx.memory.map((m) => `- ${m}`).join("\n")}`,
    `${copy.cast}:\n${cast.join("\n")}`,
    `intent: ${TurnIntentSchema.options.join(" | ")}`,
    `${copy.transcript}:\n${transcriptLines(scenario, language, transcript, 12) || "—"}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return [
    { role: "system", content: copy.system },
    { role: "user", content: user },
  ];
}
