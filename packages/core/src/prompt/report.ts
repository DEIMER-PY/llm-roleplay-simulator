import {
  type Language,
  type ScenarioDefinition,
  summarizeBenchmark,
  type Turn,
} from "@sim/contracts";
import type { ChatMessage } from "../ports.ts";
import { COPY } from "./composer.ts";
import { speakerName, transcriptLines } from "./transcript.ts";

type ReportKind = ScenarioDefinition["report"];

interface ReportCopy {
  system: string;
  tasks: Record<ReportKind, string>;
  metricsHeader: string;
  transcriptHeader: string;
}

/** Fixed wording for end-of-session reports; one task per scenario report kind. */
export const REPORT_COPY: Record<Language, ReportCopy> = {
  es: {
    system:
      "Eres un analista experto. Escribe un informe final claro en Markdown, con títulos (##) y viñetas, conciso y accionable.",
    tasks: {
      evaluation:
        "Evalúa al candidato (Usuario): fortalezas, áreas de mejora, la opinión de cada entrevistador y una recomendación final (contratar / no contratar) con una puntuación de 1 a 10.",
      debate_summary:
        "Resume el debate: postura de cada participante, mejores argumentos, puntos de acuerdo y desacuerdo, y una conclusión equilibrada.",
      glossary:
        "Crea un glosario de los modismos y expresiones regionales que aparecieron (expresión, significado, equivalente neutro) y 3 preguntas de comprensión para el usuario.",
      benchmark:
        "Actúa como juez: compara la calidad técnica, claridad y colaboración de cada modelo usando la conversación y la tabla de métricas, y declara un ganador justificado.",
      minutes:
        "Redacta el acta de la reunión: temas tratados (en orden, incluidos los cambios de tema), postura de cada participante, acuerdos, desacuerdos abiertos y una lista de pendientes con responsable.",
    },
    metricsHeader: "Métricas por modelo",
    transcriptHeader: "Transcripción:",
  },
  en: {
    system:
      "You are an expert analyst. Write a clear final report in Markdown, with headings (##) and bullet points, concise and actionable.",
    tasks: {
      evaluation:
        "Evaluate the candidate (User): strengths, areas to improve, each interviewer's opinion and a final hire / no-hire recommendation with a 1-10 score.",
      debate_summary:
        "Summarize the debate: each participant's position, strongest arguments, points of agreement and disagreement, and a balanced conclusion.",
      glossary:
        "Build a glossary of the idioms and regional expressions that came up (expression, meaning, neutral equivalent) and 3 comprehension questions for the user.",
      benchmark:
        "Act as a judge: compare each model's technical quality, clarity and collaboration using the conversation and the metrics table, and declare a justified winner.",
      minutes:
        "Write the meeting minutes: topics covered (in order, including topic changes), each participant's position, agreements, open disagreements and a list of action items with an owner.",
    },
    metricsHeader: "Per-model metrics",
    transcriptHeader: "Transcript:",
  },
};

export function composeReportPrompt(input: {
  scenario: ScenarioDefinition;
  language: Language;
  transcript: readonly Turn[];
  topic?: string;
  today?: string;
}): ChatMessage[] {
  const { scenario, language, transcript, topic, today } = input;
  const copy = REPORT_COPY[language];
  const parts = [
    copy.tasks[scenario.report],
    `${scenario.title[language]}\n${scenario.premise[language]}`,
    ...(topic ? [`${COPY[language].topic}: ${topic}`] : []),
    `${copy.transcriptHeader}\n${transcriptLines(scenario, language, transcript, 60)}`,
  ];
  if (scenario.report === "benchmark") parts.push(metricsTable(scenario, language, transcript));
  return [
    {
      role: "system",
      content: [
        copy.system,
        today && `${COPY[language].today}: ${today}. ${COPY[language].rigor}`,
        COPY[language].language,
      ]
        .filter(Boolean)
        .join("\n\n"),
    },
    { role: "user", content: parts.join("\n\n") },
  ];
}

function metricsTable(
  scenario: ScenarioDefinition,
  language: Language,
  transcript: readonly Turn[],
): string {
  const rows = summarizeBenchmark(
    scenario.cast.map((p) => p.id),
    transcript,
  ).map((r) =>
    [
      speakerName(scenario, language, r.speaker),
      r.model ?? "—",
      r.turns,
      r.errors,
      r.avgTtftMs?.toFixed(0) ?? "—",
      r.avgDurationMs?.toFixed(0) ?? "—",
      r.tokensPerSecond?.toFixed(1) ?? "—",
    ].join(" | "),
  );
  return [
    `${REPORT_COPY[language].metricsHeader}:`,
    "name | model | turns | errors | avg TTFT ms | avg duration ms | tokens/s",
    ...rows,
  ].join("\n");
}
