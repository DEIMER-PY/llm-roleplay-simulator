import {
  DEFAULT_SPEECH_SETTINGS,
  GEMINI_TTS_MODELS,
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
/** Rest after a refusal that does not say how long to wait. */
const QUOTA_PAUSE_MS = 60_000;

/** How long Google asks to wait ("Please retry in 12h14m16s"), or a minute. */
export function retryAfterMs(message: string): number {
  const m = /retry in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i.exec(message);
  if (!m || !(m[1] || m[2] || m[3])) return QUOTA_PAUSE_MS;
  return ((Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0)) * 1000;
}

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
  /** Each model has its own free daily quota: one running out moves to the next. */
  private readonly restUntil = new Map<string, number>();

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
      this.restUntil.clear();
    }
    this.settings = next;
    this.store.setSetting(KEY, next);
    return this.view();
  }

  /**
   * A turn as WAV, with the chosen model or, once its free quota is spent, the other one.
   * Throws TtsError: 409 off, 429 every model resting, the upstream status otherwise.
   */
  async synthesize(req: TtsRequest, signal?: AbortSignal): Promise<Uint8Array> {
    const s = this.settings;
    const apiKey = this.key();
    if (s.engine !== "gemini" || !apiKey) throw new TtsError("Gemini voices are off", 409);
    const now = this.opts.now ?? Date.now;

    const id = `${req.voice}|${req.style ?? ""}|${req.text}`;
    const hit = this.cache.get(id);
    if (hit) {
      this.cache.delete(id); // re-insert: most recently used last
      this.cache.set(id, hit);
      return hit;
    }
    const models = [s.model, ...GEMINI_TTS_MODELS.filter((m) => m !== s.model)];
    for (const model of models) {
      if (now() < (this.restUntil.get(model) ?? 0)) continue;
      try {
        const wav = await createGeminiTts({ apiKey, model, fetch: this.opts.fetch }).synthesize(
          req,
          signal,
        );
        this.cache.set(id, wav);
        if (this.cache.size > CACHE_MAX)
          this.cache.delete(this.cache.keys().next().value as string);
        return wav;
      } catch (err) {
        if (!(err instanceof TtsError && err.status === 429)) throw err;
        this.restUntil.set(model, now() + retryAfterMs(err.message));
      }
    }
    throw new TtsError("Gemini TTS free quota spent for now", 429);
  }
}
