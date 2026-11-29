import { type GeminiVoice, type Language, MOOD_STYLE, type Mood, type Voice } from "@sim/contracts";

export interface SpeechOptions {
  language: string;
  pitch: number;
  rate: number;
  /** Platform voice identifier; absent means the platform's default for the language. */
  voice?: string;
  /** The persona's Gemini voice and how to deliver this sentence (mood and accent). */
  gemini?: { voice: GeminiVoice; style: string };
}

/** Regional accents Gemini is asked for, so the cast keeps its origins. */
const ACCENT: Record<string, string> = {
  "es-es": "a Castilian Spanish accent from Spain",
  "es-mx": "a Mexican Spanish accent",
  "es-co": "a Colombian Spanish accent",
  "es-ar": "an Argentine Spanish accent",
  "es-cl": "a Chilean Spanish accent",
  "es-pe": "a Peruvian Spanish accent",
  "en-us": "an American English accent",
  "en-gb": "a British English accent",
  "en-au": "an Australian English accent",
};

/** Delivery for Gemini: the mood, plus the persona's regional accent when it has one. */
export function geminiStyle(mood: Mood, locale: string): string {
  const accent = ACCENT[locale.toLowerCase()];
  return accent ? `${MOOD_STYLE[mood]}, with ${accent}` : MOOD_STYLE[mood];
}

/** What the platform reports about one installed voice (a subset of expo-speech's). */
export interface SystemVoice {
  identifier: string;
  name: string;
  language: string;
}

export const DEFAULT_LOCALE: Record<Language, string> = { es: "es-ES", en: "en-US" };

/**
 * How each mood changes the persona's own pitch and rate: excitement lifts and speeds
 * the voice, worry and doubt lower and slow it. Neutral leaves it as cast.
 */
export const MOOD_PROSODY: Record<Mood, { pitch: number; rate: number }> = {
  neutral: { pitch: 1, rate: 1 },
  happy: { pitch: 1.08, rate: 1.06 },
  amused: { pitch: 1.12, rate: 1.08 },
  surprised: { pitch: 1.18, rate: 1.1 },
  thinking: { pitch: 0.97, rate: 0.9 },
  skeptical: { pitch: 0.94, rate: 0.94 },
  concerned: { pitch: 0.92, rate: 0.9 },
  annoyed: { pitch: 0.95, rate: 1.1 },
};

/**
 * System voices give no gender field, so the common names of the voices shipped by
 * Windows, macOS, Android, Chrome and Edge's natural voices are matched instead ("Microsoft Pablo", "Paulina"…).
 */
const FEMALE =
  /female|mujer|helena|laura|sabina|elvira|dalia|paloma|paulina|monica|mónica|marisol|lucia|lucía|elena|ximena|camila|salome|salomé|zira|aria|jenny|samantha|susan|hazel|karen|victoria|google|\b(?:ana|andrea|belkys|catalina|karina|paola|sofia|sofía|maria|maría|abril|irene|triana|marta|michelle|sonia|libby|natasha|emma|ava|ana)\b/i;
const MALE =
  /\bmale\b|hombre|pablo|raul|raúl|jorge|alvaro|álvaro|juan|diego|andres|andrés|gonzalo|tomas|tomás|alonso|david|mark|guy|george|daniel|alex|fred|\b(?:lorenzo|emilio|victor|víctor|sebastian|sebastián|luis|mateo|federico|arnau|saul|saúl|teo|gerardo|carlos|nicolas|nicolás|rodrigo|christopher|eric|roger|steffan|ryan|william|brian|andrew|thomas)\b/i;

function genderOf(v: SystemVoice): Voice["gender"] | undefined {
  if (MALE.test(v.name)) return "male";
  if (FEMALE.test(v.name)) return "female";
  return undefined;
}

/** FNV-1a, so the same persona keeps the same voice on every run. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const tag = (v: SystemVoice) => v.language.toLowerCase().replace("_", "-");

/** The locale a persona speaks with in this session (its own only if the language matches). */
export function localeFor(voice: Voice | undefined, language: Language): string {
  return voice?.locale.toLowerCase().startsWith(language) ? voice.locale : DEFAULT_LOCALE[language];
}

/** One persona's place in the room's voice cast. */
export interface CastVoice {
  /** Platform voice identifier, when one of the right language is installed. */
  voice?: string;
  /** The persona's pitch, pulled apart from anyone sharing the same system voice. */
  pitch: number;
}

/** How far apart (as a pitch factor) personas forced to share one voice are pushed. */
const SHARED_SPREAD = 0.3;

/**
 * Gives a room's cast its voices. Each persona gets an installed voice of its language
 * and gender (its regional locale first), always the least used one, so the room uses
 * as many different voices as the device has. When two people must share a voice, their
 * pitches are spread apart in the order of their cast pitch, so the deeper character
 * still sounds deeper and nobody sounds like a copy of someone else.
 */
export function castVoices(
  cast: readonly { id: string; voice?: Voice }[],
  voices: readonly SystemVoice[],
  language: Language,
): Map<string, CastVoice> {
  const used = new Map<string, number>();
  const chosen = cast.map((p) => {
    const locale = localeFor(p.voice, language);
    const lang = locale.slice(0, 2).toLowerCase();
    const sameLang = voices.filter((v) => tag(v).startsWith(lang));
    const gender = p.voice?.gender;
    const byGender = gender ? sameLang.filter((v) => genderOf(v) === gender) : [];
    const pool = byGender.length > 0 ? byGender : sameLang;
    const regional = (v: SystemVoice) => (tag(v) === locale.toLowerCase() ? 0 : 1);
    const ranked = [...pool].sort(
      (x, y) =>
        (used.get(x.identifier) ?? 0) - (used.get(y.identifier) ?? 0) ||
        regional(x) - regional(y) ||
        (hash(p.id + x.identifier) % 997) - (hash(p.id + y.identifier) % 997),
    );
    const id = ranked[0]?.identifier;
    if (id) used.set(id, (used.get(id) ?? 0) + 1);
    return { id: p.id, voice: id, pitch: p.voice?.pitch ?? 1 };
  });

  const out = new Map<string, CastVoice>();
  const groups = new Map<string, typeof chosen>();
  for (const c of chosen) {
    const key = c.voice ?? "";
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  for (const group of groups.values()) {
    const ordered = [...group].sort((x, y) => x.pitch - y.pitch || x.id.localeCompare(y.id));
    ordered.forEach((c, i) => {
      const k = ordered.length > 1 ? i / (ordered.length - 1) - 0.5 : 0;
      out.set(c.id, {
        ...(c.voice ? { voice: c.voice } : {}),
        pitch: clamp(c.pitch * (1 + k * SHARED_SPREAD)),
      });
    });
  }
  return out;
}

const clamp = (n: number) => Math.round(Math.min(2, Math.max(0.5, n)) * 100) / 100;

/**
 * What one sentence is spoken with: the persona's locale, rate and (cast) pitch, shaded by
 * the mood it speaks with, and its system voice when the room's cast assigned one.
 */
export function speechOptionsFor(
  voice: Voice | undefined,
  language: Language,
  mood: Mood = "neutral",
  cast?: CastVoice,
): SpeechOptions {
  const p = MOOD_PROSODY[mood];
  const locale = localeFor(voice, language);
  return {
    language: locale,
    pitch: clamp((cast?.pitch ?? voice?.pitch ?? 1) * p.pitch),
    rate: clamp((voice?.rate ?? 1) * p.rate),
    ...(cast?.voice ? { voice: cast.voice } : {}),
    ...(voice?.gemini ? { gemini: { voice: voice.gemini, style: geminiStyle(mood, locale) } } : {}),
  };
}
