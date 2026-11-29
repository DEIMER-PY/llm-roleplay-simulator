import type { Language, Voice } from "@sim/contracts";

export interface SpeechOptions {
  language: string;
  pitch: number;
  rate: number;
}

export const DEFAULT_LOCALE: Record<Language, string> = { es: "es-ES", en: "en-US" };

/**
 * Persona voices carry a regional locale; it is only used when it matches the session
 * language, otherwise a neutral locale is used while keeping the persona's pitch and rate.
 */
export function speechOptionsFor(voice: Voice | undefined, language: Language): SpeechOptions {
  const matches = voice?.locale.toLowerCase().startsWith(language);
  return {
    language: matches && voice ? voice.locale : DEFAULT_LOCALE[language],
    pitch: voice?.pitch ?? 1,
    rate: voice?.rate ?? 1,
  };
}
