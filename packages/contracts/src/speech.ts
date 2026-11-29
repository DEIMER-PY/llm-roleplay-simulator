import { z } from "zod";
import type { Mood } from "./live.ts";

/**
 * Gemini's prebuilt TTS voices with the character Google gives each one and whether it
 * sounds female or male, so a persona can be cast by personality and gender.
 */
export const GEMINI_VOICES = {
  Zephyr: { gender: "female", feel: "bright" },
  Puck: { gender: "male", feel: "upbeat" },
  Charon: { gender: "male", feel: "informative" },
  Kore: { gender: "female", feel: "firm" },
  Fenrir: { gender: "male", feel: "excitable" },
  Leda: { gender: "female", feel: "youthful" },
  Orus: { gender: "male", feel: "firm" },
  Aoede: { gender: "female", feel: "breezy" },
  Callirrhoe: { gender: "female", feel: "easy-going" },
  Autonoe: { gender: "female", feel: "bright" },
  Enceladus: { gender: "male", feel: "breathy" },
  Iapetus: { gender: "male", feel: "clear" },
  Umbriel: { gender: "male", feel: "easy-going" },
  Algieba: { gender: "male", feel: "smooth" },
  Despina: { gender: "female", feel: "smooth" },
  Erinome: { gender: "female", feel: "clear" },
  Algenib: { gender: "male", feel: "gravelly" },
  Rasalgethi: { gender: "male", feel: "informative" },
  Laomedeia: { gender: "female", feel: "upbeat" },
  Achernar: { gender: "female", feel: "soft" },
  Alnilam: { gender: "male", feel: "firm" },
  Schedar: { gender: "male", feel: "even" },
  Gacrux: { gender: "female", feel: "mature" },
  Pulcherrima: { gender: "female", feel: "forward" },
  Achird: { gender: "male", feel: "friendly" },
  Zubenelgenubi: { gender: "male", feel: "casual" },
  Vindemiatrix: { gender: "female", feel: "gentle" },
  Sadachbia: { gender: "male", feel: "lively" },
  Sadaltager: { gender: "male", feel: "knowledgeable" },
  Sulafat: { gender: "female", feel: "warm" },
} as const satisfies Record<string, { gender: "female" | "male"; feel: string }>;

export type GeminiVoice = keyof typeof GEMINI_VOICES;
export const GeminiVoiceSchema = z.enum(
  Object.keys(GEMINI_VOICES) as [GeminiVoice, ...GeminiVoice[]],
);

/**
 * How the voices are produced: the device's own (free, offline, few voices) or Gemini's
 * (expressive, needs a free Google AI Studio key; falls back to the device on any error).
 */
export const SpeechEngineIdSchema = z.enum(["system", "gemini"]);
export type SpeechEngineId = z.infer<typeof SpeechEngineIdSchema>;

export const GEMINI_TTS_MODELS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"] as const;
export const GeminiTtsModelSchema = z.enum(GEMINI_TTS_MODELS);

export const SpeechSettingsSchema = z.object({
  engine: SpeechEngineIdSchema,
  /** Empty: the LLM provider's key is used when that provider is Gemini. */
  apiKey: z.string(),
  model: GeminiTtsModelSchema,
});
export type SpeechSettings = z.infer<typeof SpeechSettingsSchema>;

export const DEFAULT_SPEECH_SETTINGS: SpeechSettings = {
  engine: "system",
  apiKey: "",
  model: "gemini-3.8-flash-lite-tts",
};

/** What the client may see: the key never leaves the server. */
export const SpeechSettingsViewSchema = SpeechSettingsSchema.omit({ apiKey: true }).extend({
  hasKey: z.boolean(),
  keyHint: z.string(),
  /** A key is available (own or the Gemini LLM provider's), so Gemini voices can play. */
  ready: z.boolean(),
});
export type SpeechSettingsView = z.infer<typeof SpeechSettingsViewSchema>;

export const SpeechSettingsPatchSchema = SpeechSettingsSchema.partial();
export type SpeechSettingsPatch = z.infer<typeof SpeechSettingsPatchSchema>;

/** Most a single TTS request may carry (a whole turn, usually; longer ones are split). */
export const TTS_TEXT_MAX = 1200;

export const TtsRequestSchema = z.object({
  text: z.string().trim().min(1).max(TTS_TEXT_MAX),
  voice: GeminiVoiceSchema,
  /** How to say it, in plain English (Gemini reads style directions in English). */
  style: z.string().max(240).optional(),
});
export type TtsRequest = z.infer<typeof TtsRequestSchema>;

/** The delivery each mood asks for; Gemini voices act it out. */
export const MOOD_STYLE: Record<Mood, string> = {
  neutral: "natural and conversational",
  happy: "cheerful and warm, with a smile in the voice",
  amused: "amused, holding back a laugh",
  surprised: "genuinely surprised and animated",
  thinking: "thoughtful and unhurried, as if working it out",
  skeptical: "skeptical and a little dry",
  concerned: "concerned and serious, slightly slower",
  annoyed: "irritated and clipped, but still polite",
};
