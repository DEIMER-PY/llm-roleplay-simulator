import { z } from "zod";

/**
 * Where the models come from. Every option speaks the OpenAI-compatible API, so one adapter
 * covers them all; the presets only pre-fill the URL. "mock" runs offline with canned lines.
 */
export const ProviderIdSchema = z.enum([
  "mock",
  "omniroute",
  "openrouter",
  "groq",
  "nvidia",
  "mistral",
  "gemini",
  "custom",
]);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export interface ProviderPreset {
  id: ProviderId;
  label: string;
  baseURL: string;
  /** Where the user creates a (free) API key; empty when no key is needed. */
  keyUrl: string;
  needsKey: boolean;
}

export const PROVIDER_PRESETS: readonly ProviderPreset[] = [
  { id: "mock", label: "Demo", baseURL: "", keyUrl: "", needsKey: false },
  {
    id: "omniroute",
    label: "OmniRoute",
    baseURL: "http://localhost:20128/v1",
    keyUrl: "http://localhost:20128",
    needsKey: true,
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    baseURL: "https://openrouter.ai/api/v1",
    keyUrl: "https://openrouter.ai/keys",
    needsKey: true,
  },
  {
    id: "groq",
    label: "Groq",
    baseURL: "https://api.groq.com/openai/v1",
    keyUrl: "https://console.groq.com/keys",
    needsKey: true,
  },
  {
    id: "nvidia",
    label: "NVIDIA NIM",
    baseURL: "https://integrate.api.nvidia.com/v1",
    keyUrl: "https://build.nvidia.com",
    needsKey: true,
  },
  {
    id: "mistral",
    label: "Mistral",
    baseURL: "https://api.mistral.ai/v1",
    keyUrl: "https://console.mistral.ai/api-keys",
    needsKey: true,
  },
  {
    id: "gemini",
    label: "Google Gemini",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    keyUrl: "https://aistudio.google.com/apikey",
    needsKey: true,
  },
  { id: "custom", label: "Custom", baseURL: "", keyUrl: "", needsKey: false },
];

/** Model ids the app asks for that are not persona models: who picks speakers, who writes reports. */
export const DIRECTOR_MODEL = "persona-fast";
export const REPORTER_MODEL = "persona-reasoning";

export const LlmSettingsSchema = z.object({
  provider: ProviderIdSchema,
  baseURL: z.string(),
  apiKey: z.string(),
  /**
   * Maps the model ids used by scenarios (combos like "persona-fast" or concrete ids) to
   * the ids the chosen provider understands. Unmapped ids are sent unchanged.
   */
  aliases: z.record(z.string(), z.string()),
});
export type LlmSettings = z.infer<typeof LlmSettingsSchema>;

/** What the client may see: the key itself never leaves the server. */
export const LlmSettingsViewSchema = LlmSettingsSchema.omit({ apiKey: true }).extend({
  hasKey: z.boolean(),
  keyHint: z.string(),
});
export type LlmSettingsView = z.infer<typeof LlmSettingsViewSchema>;

/** Partial update; omitting apiKey keeps the stored one, "" clears it. */
export const LlmSettingsPatchSchema = LlmSettingsSchema.partial();
export type LlmSettingsPatch = z.infer<typeof LlmSettingsPatchSchema>;
