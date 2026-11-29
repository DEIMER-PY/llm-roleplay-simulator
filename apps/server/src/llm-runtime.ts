import {
  DIRECTOR_MODEL,
  type LlmSettings,
  type LlmSettingsPatch,
  LlmSettingsSchema,
  type LlmSettingsView,
  type ModelRef,
  REPORTER_MODEL,
} from "@sim/contracts";
import { type DirectorPolicy, HeuristicDirector, LlmDirector, type LlmPort } from "@sim/core";
import { createGatewayLlm, createMockLlm, listModels, withAliases } from "@sim/llm";
import type { SessionStorePort } from "./ports.ts";

const KEY = "llm";

export interface DirectorChoice {
  policy: DirectorPolicy;
  source: "llm" | "heuristic";
}

export interface LlmRuntimeOptions {
  fetch?: typeof globalThis.fetch;
  mockDelayMs?: number;
}

/**
 * The LLM side of the server, switchable at runtime from the settings screen: which
 * provider, which key, and how scenario model ids map to that provider's models. Settings
 * live in the store, so they survive restarts; the key never leaves the server.
 */
export class LlmRuntime {
  private settings: LlmSettings;
  private port: LlmPort;
  private readonly heuristic = new HeuristicDirector();

  /** Stable LlmPort that always delegates to the currently configured provider. */
  readonly llm: LlmPort = { streamText: (req) => this.port.streamText(req) };

  constructor(
    private readonly store: SessionStorePort,
    seed: LlmSettings,
    private readonly opts: LlmRuntimeOptions = {},
  ) {
    this.settings = store.getSetting(KEY, LlmSettingsSchema) ?? seed;
    this.port = this.build(this.settings);
  }

  get mode(): "mock" | "gateway" {
    return this.settings.provider === "mock" ? "mock" : "gateway";
  }

  view(): LlmSettingsView {
    const { apiKey, ...rest } = this.settings;
    return { ...rest, hasKey: apiKey.length > 0, keyHint: apiKey ? `…${apiKey.slice(-4)}` : "" };
  }

  update(patch: LlmSettingsPatch): LlmSettingsView {
    const next = LlmSettingsSchema.parse({ ...this.settings, ...patch });
    if (next.provider !== "mock" && !/^https?:\/\//.test(next.baseURL)) {
      throw new Error("baseURL must start with http:// or https://");
    }
    this.port = this.build(next);
    this.settings = next;
    this.store.setSetting(KEY, next);
    return this.view();
  }

  /** The model director picks speakers; offline it is the heuristic one. */
  director(): DirectorChoice {
    return this.mode === "mock"
      ? { policy: this.heuristic, source: "heuristic" }
      : { policy: new LlmDirector(this.llm, { kind: "combo", id: DIRECTOR_MODEL }), source: "llm" };
  }

  /** The concrete model a scenario model ref resolves to with the current aliases. */
  modelLabel(model: ModelRef): string {
    return this.settings.aliases[model.id] || model.id;
  }

  /** The configured key when the LLM provider is Gemini (shared with Gemini voices). */
  geminiKey(): string {
    return this.settings.provider === "gemini" ? this.settings.apiKey : "";
  }

  reporter(): ModelRef {
    return { kind: "combo", id: REPORTER_MODEL };
  }

  /** Models offered by the configured provider (or by a candidate config being tested). */
  async models(candidate?: LlmSettingsPatch): Promise<string[]> {
    const s = LlmSettingsSchema.parse({ ...this.settings, ...candidate });
    if (s.provider === "mock") return [];
    return listModels({ baseURL: s.baseURL, apiKey: s.apiKey, fetch: this.opts.fetch });
  }

  private build(s: LlmSettings): LlmPort {
    if (s.provider === "mock") return createMockLlm({ delayMs: this.opts.mockDelayMs });
    return withAliases(
      createGatewayLlm({ baseURL: s.baseURL, apiKey: s.apiKey, fetch: this.opts.fetch }),
      s.aliases,
    );
  }
}
