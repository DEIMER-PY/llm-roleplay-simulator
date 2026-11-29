import type { Mood } from "@sim/contracts";
import {
  type ChatMessage,
  COPY,
  type LlmPort,
  type LlmStream,
  MEMORY_COPY,
  REPORT_COPY,
} from "@sim/core";

export interface MockOptions {
  /** Delay between chunks, to make streaming visible in the UI. */
  delayMs?: number;
  /** Picks a line index; defaults to a rotating counter so consecutive lines differ. */
  random?: () => number;
}

type Lang = "es" | "en";

/** A canned line and the mood the persona says it with (drives the avatar in demo mode). */
type Line = readonly [Mood, string];

const OPENING: Record<Lang, Line[]> = {
  es: [
    [
      "happy",
      "Bienvenidos. Empecemos por el contexto: ¿cuál es el problema que queremos resolver?",
    ],
    ["neutral", "Gracias por estar aquí. Empecemos: cuéntennos su punto de partida."],
  ],
  en: [
    ["happy", "Welcome, everyone. Let's start with the context: what problem are we solving?"],
    ["neutral", "Thanks for joining. Let's start: tell us where you're coming from."],
  ],
};

const TOPIC: Record<Lang, Line[]> = {
  es: [
    ["happy", "Perfecto, hoy hablamos de «{topic}». ¿Qué es lo primero que deberíamos aclarar?"],
    ["thinking", "Sobre «{topic}», yo empezaría por los riesgos. ¿Qué opinan?"],
  ],
  en: [
    ["happy", 'Great, today we\'re talking about "{topic}". What should we clarify first?'],
    ["thinking", 'On "{topic}", I\'d start with the risks. What do you think?'],
  ],
};

const TO_PERSONA: Record<Lang, Line[]> = {
  es: [
    ["thinking", "{to}, me interesa lo que dices, pero quiero ver un ejemplo concreto."],
    ["skeptical", "Buen punto, {to}. Aun así, ¿cómo lo medirías en producción?"],
    ["concerned", "No estoy del todo de acuerdo, {to}; el riesgo me parece mayor."],
    ["surprised", "¡Vaya, {to}! No lo había visto así. ¿Podrías profundizar?"],
    ["amused", "Ja, {to}, eso me recuerda a mi primer proyecto. Sigue, sigue."],
    ["annoyed", "{to}, con todo respeto, eso ya lo discutimos y no funcionó."],
  ],
  en: [
    ["thinking", "{to}, that's interesting, but I'd like a concrete example."],
    ["skeptical", "Good point, {to}. Still, how would you measure it in production?"],
    ["concerned", "I don't fully agree, {to}; the risk looks bigger to me."],
    ["surprised", "Wow, {to}! I hadn't seen it that way. Could you go deeper?"],
    ["amused", "Ha, {to}, that reminds me of my first project. Go on."],
    ["annoyed", "{to}, with respect, we already tried that and it didn't work."],
  ],
};

const TO_USER: Record<Lang, Line[]> = {
  es: [
    ["happy", "Gracias por tu respuesta. ¿Puedes darme un ejemplo concreto de tu experiencia?"],
    ["thinking", "Interesante. ¿Qué harías distinto si tuvieras la mitad del presupuesto?"],
    ["skeptical", "Entiendo. ¿Cómo medirías si eso funcionó?"],
  ],
  en: [
    ["happy", "Thanks for your answer. Can you give me a concrete example from your experience?"],
    ["thinking", "Interesting. What would you do differently with half the budget?"],
    ["skeptical", "I see. How would you measure whether that worked?"],
  ],
};

const USER_LABELS = new Set(["Usuario", "User"]);

/** Introductions follow one template per language, so the demo memory can read them back. */
const INTRO: Record<Lang, { say: string; read: RegExp; note: string }> = {
  es: {
    say: "¡Hola a todos! Soy {name} y funciono con {model}. Lo mío es: {role}. Me gustaría encargarme de eso en este proyecto.",
    read: /^[^:]+: ¡Hola a todos! Soy (.+?) y funciono con (.+?)\. Lo mío es: (.+?)\. /,
    note: "{name} funciona con {model} y se encarga de: {role}",
  },
  en: {
    say: "Hi everyone! I'm {name} and I run on {model}. My thing is: {role}. I'd like to own that on this project.",
    read: /^[^:]+: Hi everyone! I'm (.+?) and I run on (.+?)\. My thing is: (.+?)\. /,
    note: "{name} runs on {model} and owns: {role}",
  },
};

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

/** The value after "<label>: " on its own line of the system prompt. */
const field = (system: string, label: string) =>
  system
    .split("\n")
    .find((l) => l.startsWith(`${label}: `))
    ?.slice(label.length + 2)
    .trim() ?? "";

function introduce(lang: Lang, system: string): string {
  const copy = COPY[lang];
  const values = {
    name: field(system, copy.you),
    model: field(system, copy.model) || "persona-fast",
    role: field(system, copy.role),
  };
  return `[[mood:happy]] ${fill(INTRO[lang].say, values)}`;
}

/** Deterministic team memory: who runs on which model and owns what, from the introductions. */
function mockMemory(lang: Lang, messages: ChatMessage[]): string {
  const prompt = messages.at(-1)?.content ?? "";
  const intro = INTRO[lang];
  const notes = prompt.split("\n").flatMap((line) => {
    const m = line.match(intro.read);
    if (!m) return [];
    const [, name = "", model = "", role = ""] = m;
    return [{ kind: "member", text: fill(intro.note, { name, model, role }) }];
  });
  return JSON.stringify(notes);
}

/**
 * Offline LlmPort for development without API keys and for end-to-end tests.
 * Never touches the network; output is plausible, short and in the requested language.
 */
export function createMockLlm(opts: MockOptions = {}): LlmPort {
  const delayMs = opts.delayMs ?? 40;
  let counter = 0;
  const pick = (n: number) => (opts.random ? Math.floor(opts.random() * n) % n : counter++ % n);

  return {
    streamText({ model, messages, signal }): LlmStream {
      const started = Date.now();
      const system = messages.find((m) => m.role === "system")?.content ?? "";
      const lang: Lang = system.includes("Respond exclusively in English.") ? "en" : "es";
      const line = system.startsWith(REPORT_COPY[lang].system)
        ? mockReport(lang, messages)
        : system.startsWith(MEMORY_COPY[lang].system)
          ? mockMemory(lang, messages)
          : system.includes(COPY[lang].intents.introduce)
            ? introduce(lang, system)
            : reply(lang, messages, pick);
      const words = line.split(/(?<= )/);

      async function* gen(): AsyncGenerator<string> {
        for (const word of words) {
          if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
          if (signal?.aborted) return;
          yield word;
        }
      }
      const metrics = Promise.resolve({
        model: model.id,
        ttftMs: delayMs,
        durationMs: Date.now() - started + delayMs * words.length,
        outputTokens: words.length,
      });
      return { textStream: gen(), metrics };
    },
  };
}

function reply(lang: Lang, messages: ChatMessage[], pick: (n: number) => number): string {
  const system = messages.find((m) => m.role === "system")?.content ?? "";
  const topic = system.match(/^(?:Tema de hoy|Today's topic): (.+)$/m)?.[1]?.trim();
  const history = messages.filter((m) => m.role !== "system").map((m) => m.content);
  const to = lastSpeaker(messages);
  const pool =
    topic && !history.some((text) => text.includes(topic))
      ? TOPIC[lang]
      : !to
        ? OPENING[lang]
        : USER_LABELS.has(to)
          ? TO_USER[lang]
          : TO_PERSONA[lang];
  const render = ([mood, line]: Line) =>
    [mood, line.replace("{to}", to ?? "").replace("{topic}", topic ?? "")] as const;
  // Prefer lines nobody has said yet, so the demo never echoes a previous turn.
  const fresh = pool.map(render).filter(([, line]) => !history.some((h) => h.includes(line)));
  const options = fresh.length > 0 ? fresh : pool.map(render);
  const [mood, line] = options[pick(options.length)] ?? (["neutral", ""] as const);
  return `[[mood:${mood}]] ${line}`;
}

const REPORT_TEXT: Record<Lang, { title: string; turns: string; note: string }> = {
  es: {
    title: "## Informe (modo demo sin API key)",
    turns: "intervenciones",
    note: "Elige un proveedor en Configuración para obtener un análisis real generado por un modelo.",
  },
  en: {
    title: "## Report (demo mode, no API key)",
    turns: "turns",
    note: "Pick a provider in Settings to get a real model-written analysis.",
  },
};

/** Deterministic Markdown report: turn count per speaker found in the transcript. */
function mockReport(lang: Lang, messages: ChatMessage[]): string {
  const copy = REPORT_TEXT[lang];
  const counts = new Map<string, number>();
  const prompt = messages.at(-1)?.content ?? "";
  const header = REPORT_COPY[lang].transcriptHeader;
  // The transcript block runs from its header to the next blank line.
  const block = prompt.slice(prompt.indexOf(header) + header.length).split("\n\n")[0] ?? "";
  for (const line of block.split("\n")) {
    const name = line.match(/^([^:|]{1,40}): /)?.[1];
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const rows = [...counts].map(([name, n]) => `- **${name}**: ${n} ${copy.turns}`);
  return [copy.title, "", ...rows, "", `> ${copy.note}`].join("\n");
}

function lastSpeaker(messages: ChatMessage[]): string | undefined {
  const last = [...messages].reverse().find((m) => m.role === "user");
  return last?.content.split(":")[0]?.trim();
}
