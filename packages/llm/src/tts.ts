import type { TtsRequest } from "@sim/contracts";

export const GEMINI_INTERACTIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

export interface GeminiTtsOptions {
  apiKey: string;
  model: string;
  /** Injected for tests; defaults to global fetch. */
  fetch?: typeof globalThis.fetch;
  url?: string;
}

/** A failed synthesis, with the upstream HTTP status (429 = out of free quota). */
export class TtsError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "TtsError";
  }
}

export interface TtsPort {
  /** One sentence as a WAV file (24 kHz, mono, 16-bit PCM). */
  synthesize(req: TtsRequest, signal?: AbortSignal): Promise<Uint8Array>;
}

/**
 * Gemini text-to-speech through the Interactions API: the transcript goes verbatim as
 * text and the delivery (the persona's mood) as a speech_metadata style, so the voice
 * acts it out without reading the direction aloud.
 */
export function createGeminiTts(opts: GeminiTtsOptions): TtsPort {
  const doFetch = opts.fetch ?? globalThis.fetch;
  return {
    async synthesize({ text, voice, style }, signal) {
      const res = await doFetch(opts.url ?? GEMINI_INTERACTIONS_URL, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": opts.apiKey },
        body: JSON.stringify({
          model: opts.model,
          input: [
            {
              type: "user_input",
              content: [
                {
                  type: "text",
                  text,
                  ...(style ? { annotations: [{ type: "speech_metadata", style }] } : {}),
                },
              ],
            },
          ],
          response_format: { type: "audio", mime_type: "audio/wav" },
          generation_config: { speech_config: [{ voice }] },
        }),
        signal,
      });
      if (!res.ok) {
        const detail = (await res.text().catch(() => "")).slice(0, 300);
        throw new TtsError(`Gemini TTS ${res.status}: ${detail}`, res.status);
      }
      const data = audioData(await res.json());
      if (!data) throw new TtsError("Gemini TTS returned no audio", 502);
      return Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    },
  };
}

interface Part {
  type?: string;
  data?: string;
}

/** The base64 audio of a reply: the last audio part of the model's output step. */
export function audioData(body: unknown): string | undefined {
  const b = body as {
    output_audio?: { data?: string };
    steps?: { type?: string; content?: Part[] }[];
  };
  if (b.output_audio?.data) return b.output_audio.data;
  const parts = (b.steps ?? [])
    .filter((s) => s.type === "model_output")
    .flatMap((s) => s.content ?? [])
    .filter((p) => p.type === "audio" && p.data);
  return parts.at(-1)?.data;
}
