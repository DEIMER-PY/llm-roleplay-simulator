import { speakingBudgetMs } from "@sim/contracts";
import type { SpeechOptions } from "./options.ts";
import type { SpeechEngine } from "./queue.ts";

/** A clip being played; `ended` resolves when it finishes, fails or is stopped. */
export interface Playback {
  ended: Promise<void>;
  stop(): void;
}

export interface GeminiEngineDeps {
  /** The device engine: it speaks whatever Gemini cannot (off, quota, offline, error). */
  fallback: SpeechEngine;
  /** Whether Gemini voices are on and the server holds a key (from speech.get). */
  enabled: () => boolean;
  /** Fetches one sentence of audio from the server's /tts route. */
  fetchAudio: (body: { text: string; voice: string; style?: string }) => Promise<Response>;
  /** Plays audio bytes; on the web an <audio> element. */
  play: (audio: Blob) => Playback;
  now?: () => number;
}

/** After a refusal (voices off, quota), the device voices take over for this long. */
export const GEMINI_RETRY_MS = 60_000;
/** Sentences fetched ahead of time, waiting for their turn in the queue. */
const PREFETCH_MAX = 12;
/** Longest wait for a sentence's audio (Gemini takes a few seconds per sentence). */
export const FETCH_TIMEOUT_MS = 15_000;

/**
 * Speaks a persona's sentence with its Gemini voice, acting out its mood. Sentences are
 * requested as soon as they are queued (`prepare`), so while one plays the next is on its
 * way. Any failure falls back to the device voice for that sentence, and a refusal from
 * the server (off or out of quota) keeps Gemini aside for a minute instead of retrying.
 */
export function createGeminiEngine(deps: GeminiEngineDeps): SpeechEngine {
  const now = deps.now ?? Date.now;
  const pending = new Map<string, Promise<Blob | null>>();
  let resting = 0;
  let current: Playback | null = null;
  /** Bumped by stop(): audio that arrives for an older epoch is dropped, never played. */
  let epoch = 0;

  const keyOf = (text: string, o: SpeechOptions) =>
    o.gemini ? `${o.gemini.voice}|${o.gemini.style}|${text}` : "";
  const usable = (o: SpeechOptions) => Boolean(o.gemini) && deps.enabled() && now() >= resting;

  function request(text: string, o: SpeechOptions): Promise<Blob | null> {
    const key = keyOf(text, o);
    const known = pending.get(key);
    if (known) return known;
    const gemini = o.gemini;
    if (!gemini) return Promise.resolve(null);
    const job = deps
      .fetchAudio({ text, voice: gemini.voice, style: gemini.style })
      .then(async (res) => {
        if (res.ok) return await res.blob();
        if (res.status === 409 || res.status === 429) resting = now() + GEMINI_RETRY_MS;
        return null;
      })
      .catch(() => null);
    pending.set(key, job);
    while (pending.size > PREFETCH_MAX) pending.delete(pending.keys().next().value as string);
    return job;
  }

  return {
    prepare(text, options) {
      if (usable(options)) void request(text, options);
    },
    speak(text, options, done) {
      if (!usable(options)) return deps.fallback.speak(text, options, done);
      const key = keyOf(text, options);
      const mine = epoch;
      let settled = false;
      let guard: ReturnType<typeof setTimeout> | undefined;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        done();
      };
      /** The device voice says this sentence instead (unless the speaker was cut off). */
      const device = () => {
        if (settled) return;
        if (mine !== epoch) return finish();
        settled = true;
        clearTimeout(guard);
        deps.fallback.speak(text, options, done);
      };
      // Waiting for the audio has its own limit: a slow or busy server never means silence.
      guard = setTimeout(device, FETCH_TIMEOUT_MS);
      request(text, options).then((audio) => {
        pending.delete(key);
        if (settled) return;
        if (mine !== epoch) return finish();
        if (!audio) return device();
        clearTimeout(guard);
        const playback = deps.play(audio);
        current = playback;
        // Counted from the first sound, like the device engine: a stuck clip never stalls.
        guard = setTimeout(() => {
          playback.stop();
          finish();
        }, speakingBudgetMs(text) * 2);
        playback.ended.then(() => {
          if (current === playback) current = null;
          finish();
        });
      });
    },
    stop() {
      epoch++;
      current?.stop();
      current = null;
      deps.fallback.stop();
    },
  };
}

/** Plays a clip through an <audio> element (web only). */
export function playInBrowser(audio: Blob): Playback {
  const url = URL.createObjectURL(audio);
  const el = new Audio(url);
  let resolve: () => void = () => {};
  const ended = new Promise<void>((r) => {
    resolve = r;
  }).finally(() => URL.revokeObjectURL(url));
  el.onended = () => resolve();
  el.onerror = () => resolve();
  el.play().catch(() => resolve());
  return {
    ended,
    stop() {
      el.pause();
      resolve();
    },
  };
}
