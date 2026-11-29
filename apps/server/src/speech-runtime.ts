import {
  DEFAULT_SPEECH_SETTINGS,
  type SpeechSettings,
  type SpeechSettingsPatch,
  SpeechSettingsSchema,
  type SpeechSettingsView,
  type TtsRequest,
} from "@sim/contracts";
import { createGeminiTts, TtsError } from "@sim/llm";
import type { SessionStorePort } from "./ports.ts";

const KEY = "speech";
/** Sentences kept in memory: a replay or a repeated line costs no quota. */
const CACHE_MAX = 200;
/** After Google says "out of quota", stop asking for a while; the client uses its voices. */
const QUOTA_PAUSE_MS = 60_000;

export interface SpeechRuntimeOptions {
  /** The LLM provider's key when that provider is Gemini, so one key serves both. */
  sharedKey: () => string;
  fetch?: typeof globalThis.fetch;
  now?: () => number;
}

/**
 * The voice side of the server: whether personas speak with Gemini voices, with which
 * model and key. Like the LLM settings it lives in the store and the key never leaves
 * the server; the client only receives audio.
 */
export class SpeechRuntime {
  private settings: SpeechSettings;
  private readonly cache = new Map<string, Uint8Array>();
  private pausedUntil = 0;

  constructor(
    private readonly store: SessionStorePort,
    private readonly opts: SpeechRuntimeOptions,
  ) {
    this.settings = store.getSetting(KEY, SpeechSettingsSchema) ?? DEFAULT_SPEECH_SETTINGS;
  }

  private key(): string {
    return this.settings.apiKey || this.opts.sharedKey();
  }

  view(): SpeechSettingsView {
    const { apiKey, ...rest } = this.settings;
    return {
      ...rest,
      hasKey: apiKey.length > 0,
      keyHint: apiKey ? `…${apiKey.slice(-4)}` : "",
      ready: this.key().length > 0,
    };
  }

  update(patch: SpeechSettingsPatch): SpeechSettingsView {
    const next = SpeechSettingsSchema.parse({ ...this.settings, ...patch });
    if (next.model !== this.settings.model || next.apiKey !== this.settings.apiKey) {
      this.cache.clear();
      this.pausedUntil = 0;
    }
    this.settings = next;
    this.store.setSetting(KEY, next);
    return this.view();
  }

  /** One sentence as WAV; throws TtsError (409 off, 429 quota, upstream status otherwise). */
  async synthesize(req: TtsRequest, signal?: AbortSignal): Promise<Uint8Array> {
    const s = this.settings;
    const apiKey = this.key();
    if (s.engine !== "gemini" || !apiKey) throw new TtsError("Gemini voices are off", 409);
    const now = this.opts.now ?? Date.now;
    if (now() < this.pausedUntil) throw new TtsError("Gemini TTS quota paused", 429);

    const id = `${s.model}|${req.voice}|${req.style ?? ""}|${req.text}`;
    const hit = this.cache.get(id);
    if (hit) {
      this.cache.delete(id); // re-insert: most recently used last
      this.cache.set(id, hit);
      return hit;
    }
    try {
      const wav = await createGeminiTts({
        apiKey,
        model: s.model,
        fetch: this.opts.fetch,
      }).synthesize(req, signal);
      this.cache.set(id, wav);
      if (this.cache.size > CACHE_MAX) this.cache.delete(this.cache.keys().next().value as string);
      return wav;
    } catch (err) {
      if (err instanceof TtsError && err.status === 429) this.pausedUntil = now() + QUOTA_PAUSE_MS;
      throw err;
    }
  }
}
