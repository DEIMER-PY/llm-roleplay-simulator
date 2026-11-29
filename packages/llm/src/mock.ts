import type { ChatMessage, LlmPort, LlmStream } from "@sim/core";

export interface MockOptions {
  /** Delay between chunks, to make streaming visible in the UI. */
  delayMs?: number;
  /** Picks a line index; defaults to a rotating counter so consecutive lines differ. */
  random?: () => number;
}

type Lang = "es" | "en";

const OPENING: Record<Lang, string[]> = {
  es: [
    "Bienvenidos. Empecemos por el contexto: ¿cuál es el problema que queremos resolver?",
    "Gracias por estar aquí. Empecemos: cuéntennos su punto de partida.",
  ],
  en: [
    "Welcome, everyone. Let's start with the context: what problem are we solving?",
    "Thanks for joining. Let's start: tell us where you're coming from.",
  ],
};

const TO_PERSONA: Record<Lang, string[]> = {
  es: [
    "{to}, me interesa lo que dices, pero quiero ver un ejemplo concreto.",
    "Buen punto, {to}. Aun así, ¿cómo lo medirías en producción?",
    "No estoy del todo de acuerdo, {to}; el riesgo me parece mayor.",
    "{to}, ¿podrías profundizar un poco más en eso?",
  ],
  en: [
    "{to}, that's interesting, but I'd like a concrete example.",
    "Good point, {to}. Still, how would you measure it in production?",
    "I don't fully agree, {to}; the risk looks bigger to me.",
    "{to}, could you go a bit deeper on that?",
  ],
};

const TO_USER: Record<Lang, string[]> = {
  es: [
    "Gracias por tu respuesta. ¿Puedes darme un ejemplo concreto de tu experiencia?",
    "Interesante. ¿Qué harías distinto si tuvieras la mitad del presupuesto?",
    "Entiendo. ¿Cómo medirías si eso funcionó?",
  ],
  en: [
    "Thanks for your answer. Can you give me a concrete example from your experience?",
    "Interesting. What would you do differently with half the budget?",
    "I see. How would you measure whether that worked?",
  ],
};

const USER_LABELS = new Set(["Usuario", "User"]);

/**
 * Offline LlmPort for development without API keys and for end-to-end tests.
 * Never touches the network; output is plausible, short and in the requested language.
 */
export function createMockLlm(opts: MockOptions = {}): LlmPort {
  const delayMs = opts.delayMs ?? 40;
  let counter = 0;
  const pick = (n: number) => (opts.random ? Math.floor(opts.random() * n) % n : counter++ % n);

  return {
    streamText({ model, messages }): LlmStream {
      const started = Date.now();
      const system = messages.find((m) => m.role === "system")?.content ?? "";
      const lang: Lang = system.includes("Respond exclusively in English.") ? "en" : "es";
      const to = lastSpeaker(messages);
      const pool = !to ? OPENING[lang] : USER_LABELS.has(to) ? TO_USER[lang] : TO_PERSONA[lang];
      const line = (pool[pick(pool.length)] ?? pool[0] ?? "").replace("{to}", to ?? "");
      const words = line.split(/(?<= )/);

      async function* gen(): AsyncGenerator<string> {
        for (const word of words) {
          if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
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

function lastSpeaker(messages: ChatMessage[]): string | undefined {
  const last = [...messages].reverse().find((m) => m.role === "user");
  return last?.content.split(":")[0]?.trim();
}
