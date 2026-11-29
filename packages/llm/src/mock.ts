import type { ChatMessage, LlmPort, LlmStream } from "@sim/core";

export interface MockOptions {
  /** Delay between chunks, to make streaming visible in the UI. */
  delayMs?: number;
  random?: () => number;
}

const LINES = {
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
} as const;

/**
 * Offline LlmPort for development without API keys and for end-to-end tests.
 * Deterministic when `random` is fixed; never touches the network.
 */
export function createMockLlm(opts: MockOptions = {}): LlmPort {
  const delayMs = opts.delayMs ?? 40;
  const random = opts.random ?? Math.random;

  return {
    streamText({ model, messages }): LlmStream {
      const started = Date.now();
      const system = messages.find((m) => m.role === "system")?.content ?? "";
      const lang = system.includes("Respond exclusively in English.") ? "en" : "es";
      const pool = LINES[lang];
      const line = pool[Math.floor(random() * pool.length)] ?? pool[0];
      const text = line.replace("{to}", lastSpeaker(messages) ?? (lang === "es" ? "Bien" : "Well"));
      const words = text.split(/(?<= )/);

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
