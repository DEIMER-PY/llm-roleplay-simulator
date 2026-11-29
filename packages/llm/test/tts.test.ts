import { describe, expect, it, vi } from "vitest";
import { audioData, createGeminiTts, GEMINI_INTERACTIONS_URL, TtsError } from "../src/tts.ts";

const WAV = btoa("RIFF....WAVE");

const reply = (data = WAV) =>
  new Response(
    JSON.stringify({
      steps: [
        { type: "user_input", content: [{ type: "text", text: "hola" }] },
        { type: "model_output", content: [{ type: "audio", data, mime_type: "audio/wav" }] },
      ],
    }),
    { headers: { "content-type": "application/json" } },
  );

describe("createGeminiTts", () => {
  it("sends the transcript, the voice and the mood as a style, and returns the WAV", async () => {
    const fetch = vi.fn(async () => reply());
    const tts = createGeminiTts({ apiKey: "k", model: "gemini-3.8-flash-lite-tts", fetch });
    const wav = await tts.synthesize({ text: "Hola", voice: "Kore", style: "cheerful" });
    expect(new TextDecoder().decode(wav)).toBe("RIFF....WAVE");

    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(GEMINI_INTERACTIONS_URL);
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("k");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("gemini-3.8-flash-lite-tts");
    expect(body.input[0].content[0]).toEqual({
      type: "text",
      text: "Hola",
      annotations: [{ type: "speech_metadata", style: "cheerful" }],
    });
    expect(body.generation_config.speech_config).toEqual([{ voice: "Kore" }]);
    expect(body.response_format).toEqual({ type: "audio", mime_type: "audio/wav" });
  });

  it("reports the upstream status, so the server can tell quota from a bad key", async () => {
    const fetch = vi.fn(async () => new Response("quota", { status: 429 }));
    const tts = createGeminiTts({ apiKey: "k", model: "m", fetch });
    const err = await tts.synthesize({ text: "Hola", voice: "Puck" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TtsError);
    expect((err as TtsError).status).toBe(429);
  });
});

describe("audioData", () => {
  it("reads the SDK shortcut and the last audio part of the output", () => {
    expect(audioData({ output_audio: { data: "A" } })).toBe("A");
    expect(audioData({ steps: [] })).toBeUndefined();
  });
});
