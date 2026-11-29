import { GEMINI_TTS_MODELS } from "@sim/contracts";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { retryAfterMs } from "../src/speech-runtime.ts";
import { testStack } from "./helpers.ts";

const config = { corsOrigins: ["http://localhost:8081"] };
const WAV = btoa("RIFF-audio");

function geminiReply() {
  return new Response(
    JSON.stringify({ steps: [{ type: "model_output", content: [{ type: "audio", data: WAV }] }] }),
    { headers: { "content-type": "application/json" } },
  );
}

function stack(fetch: typeof globalThis.fetch = vi.fn(async () => geminiReply())) {
  const { hub, runtime, speech } = testStack(fetch);
  const app = createApp(config, hub, runtime, speech);
  const tts = (body: unknown) =>
    app.request("/tts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return { runtime, speech, tts, fetch };
}

const say = { text: "Hola equipo", voice: "Kore", style: "cheerful" };

describe("Gemini voices", () => {
  it("is off by default, so the client keeps the device voices", async () => {
    const { tts, speech } = stack();
    expect(speech.view()).toMatchObject({ engine: "system", ready: false, hasKey: false });
    expect((await tts(say)).status).toBe(409);
  });

  it("speaks with its own key, which the view never reveals", async () => {
    const { tts, speech, fetch } = stack();
    const view = speech.update({ engine: "gemini", apiKey: "secret-key-1234" });
    expect(view).toMatchObject({ ready: true, hasKey: true, keyHint: "…1234" });
    expect(JSON.stringify(view)).not.toContain("secret-key");
    const res = await tts(say);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/wav");
    expect(new TextDecoder().decode(await res.arrayBuffer())).toBe("RIFF-audio");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reuses the LLM key when the provider is Gemini", () => {
    const { runtime, speech } = stack();
    runtime.update({
      provider: "gemini",
      baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
      apiKey: "shared-key",
    });
    expect(speech.update({ engine: "gemini" })).toMatchObject({ ready: true, hasKey: false });
  });

  it("serves a repeated sentence from memory", async () => {
    const { tts, speech, fetch } = stack();
    speech.update({ engine: "gemini", apiKey: "k" });
    await tts(say);
    await tts(say);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("stops asking for a while once every model's free quota runs out", async () => {
    const fetch = vi.fn(async () => new Response("quota", { status: 429 }));
    const { tts, speech } = stack(fetch);
    speech.update({ engine: "gemini", apiKey: "k" });
    expect((await tts(say)).status).toBe(429);
    expect((await tts({ ...say, text: "Otra frase" })).status).toBe(429);
    expect(fetch).toHaveBeenCalledTimes(GEMINI_TTS_MODELS.length);
  });

  it("moves to the other model when one runs out, for as long as Google asks", async () => {
    const spent = "Rate limit exceeded (limit: 10 requests per day). Please retry in 12h14m16s.";
    const fetch = vi.fn(async (_url: unknown, init?: RequestInit) =>
      String(init?.body).includes(GEMINI_TTS_MODELS[0])
        ? new Response(spent, { status: 429 })
        : geminiReply(),
    );
    const { tts, speech } = stack(fetch as typeof globalThis.fetch);
    speech.update({ engine: "gemini", model: GEMINI_TTS_MODELS[0], apiKey: "k" });
    expect((await tts(say)).status).toBe(200);
    expect((await tts({ ...say, text: "Otra frase" })).status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(retryAfterMs(spent)).toBe(((12 * 60 + 14) * 60 + 16) * 1000);
    expect(retryAfterMs("quota")).toBe(60_000);
  });

  it("rejects malformed requests", async () => {
    const { tts, speech } = stack();
    speech.update({ engine: "gemini", apiKey: "k" });
    expect((await tts({ text: "", voice: "Nobody" })).status).toBe(400);
  });
});
