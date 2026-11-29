import { describe, expect, it, vi } from "vitest";
import {
  createGeminiEngine,
  FETCH_TIMEOUT_MS,
  GEMINI_RETRY_MS,
  type Playback,
} from "../src/voice/gemini.ts";
import { geminiStyle, type SpeechOptions, speechOptionsFor } from "../src/voice/options.ts";
import type { SpeechEngine } from "../src/voice/queue.ts";

const withGemini: SpeechOptions = {
  language: "es-CO",
  pitch: 1,
  rate: 1,
  gemini: { voice: "Sulafat", style: "cheerful" },
};

function setup(opts: { status?: number; enabled?: boolean } = {}) {
  let clock = 0;
  const fallback: SpeechEngine & { said: string[] } = {
    said: [],
    speak(text, _o, done) {
      this.said.push(text);
      done();
    },
    stop: vi.fn(),
  };
  const played: Blob[] = [];
  const stops: (() => void)[] = [];
  const fetchAudio = vi.fn(
    async () => new Response(new Blob(["wav"]), { status: opts.status ?? 200 }),
  );
  const play = (audio: Blob): Playback => {
    played.push(audio);
    let end: () => void = () => {};
    const ended = new Promise<void>((r) => {
      end = r;
    });
    stops.push(end);
    return { ended, stop: end };
  };
  const engine = createGeminiEngine({
    fallback,
    enabled: () => opts.enabled ?? true,
    fetchAudio,
    play,
    now: () => clock,
  });
  const speak = (text: string, o: SpeechOptions = withGemini) =>
    new Promise<void>((done) => engine.speak(text, o, done));
  return {
    engine,
    fallback,
    played,
    stops,
    fetchAudio,
    speak,
    tick: (ms: number) => {
      clock += ms;
    },
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("Gemini engine", () => {
  it("plays the persona's Gemini voice and finishes when the clip ends", async () => {
    const t = setup();
    const spoken = t.speak("Hola");
    await flush();
    expect(t.played).toHaveLength(1);
    expect(t.fetchAudio).toHaveBeenCalledWith({
      text: "Hola",
      voice: "Sulafat",
      style: "cheerful",
    });
    t.stops[0]?.();
    await spoken;
    expect(t.fallback.said).toEqual([]);
  });

  it("fetches a queued sentence ahead and does not ask twice", async () => {
    const t = setup();
    t.engine.prepare?.("Siguiente", withGemini);
    const spoken = t.speak("Siguiente");
    await flush();
    t.stops[0]?.();
    await spoken;
    expect(t.fetchAudio).toHaveBeenCalledTimes(1);
  });

  it("uses the device voice when off, or for personas without a Gemini voice", async () => {
    const off = setup({ enabled: false });
    await off.speak("Hola");
    expect(off.fallback.said).toEqual(["Hola"]);
    const plain = setup();
    await plain.speak("Hola", { language: "es-ES", pitch: 1, rate: 1 });
    expect(plain.fallback.said).toEqual(["Hola"]);
    expect(plain.fetchAudio).not.toHaveBeenCalled();
  });

  it("falls back on a refusal and rests for a minute before trying again", async () => {
    const t = setup({ status: 429 });
    await t.speak("Uno");
    await t.speak("Dos");
    expect(t.fallback.said).toEqual(["Uno", "Dos"]);
    expect(t.fetchAudio).toHaveBeenCalledTimes(1);
    t.tick(GEMINI_RETRY_MS);
    await t.speak("Tres");
    expect(t.fetchAudio).toHaveBeenCalledTimes(2);
  });

  it("waits for slow audio without cutting it, and uses the device voice past the limit", async () => {
    vi.useFakeTimers();
    try {
      const said: string[] = [];
      const engine = createGeminiEngine({
        fallback: {
          speak: (text, _o, done) => {
            said.push(text);
            done();
          },
          stop: () => {},
        },
        enabled: () => true,
        fetchAudio: () => new Promise<Response>(() => {}), // never answers
        play: () => ({ ended: Promise.resolve(), stop: () => {} }),
      });
      const done = vi.fn();
      engine.speak("Hola", withGemini, done);
      await vi.advanceTimersByTimeAsync(FETCH_TIMEOUT_MS - 1);
      expect(done).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(said).toEqual(["Hola"]);
      expect(done).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it("never starts a clip that arrives after the speaker was cut off", async () => {
    const t = setup();
    const spoken = t.speak("Me interrumpen");
    t.engine.stop();
    await spoken;
    expect(t.played).toEqual([]);
  });
});

describe("Gemini delivery", () => {
  it("asks for the mood and the persona's regional accent", () => {
    expect(geminiStyle("happy", "es-CO")).toContain("Colombian");
    expect(geminiStyle("concerned", "es-CO")).toMatch(/^concerned/);
    const o = speechOptionsFor(
      { locale: "es-AR", pitch: 1, rate: 1, gemini: "Schedar" },
      "es",
      "skeptical",
    );
    expect(o.gemini).toEqual({ voice: "Schedar", style: geminiStyle("skeptical", "es-AR") });
  });
});
