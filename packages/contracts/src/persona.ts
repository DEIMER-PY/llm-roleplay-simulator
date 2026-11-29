import { z } from "zod";
import { LocalizedTextSchema } from "./language.ts";
import { GeminiVoiceSchema } from "./speech.ts";

export const ModelRefSchema = z.object({
  kind: z.enum(["combo", "model"]),
  id: z.string().min(1),
});
export type ModelRef = z.infer<typeof ModelRefSchema>;

/** Text-to-speech hints; clients map them to the closest available system voice. */
export const VoiceSchema = z.object({
  locale: z.string().min(2),
  pitch: z.number().min(0.5).max(2).default(1),
  rate: z.number().min(0.5).max(2).default(1),
  /** Picks a matching system voice; the platform's default when absent or unavailable. */
  gender: z.enum(["female", "male"]).optional(),
  /** Gemini voice cast for this persona's personality (used when Gemini voices are on). */
  gemini: GeminiVoiceSchema.optional(),
});
export type Voice = z.infer<typeof VoiceSchema>;

/**
 * Look of the persona's illustrated avatar. Every field is optional: missing ones are
 * derived from the persona id, so two personas never look alike by accident.
 */
export const AvatarSchema = z.object({
  /** Index into the client's skin tone palette (0 lightest … 5 deepest). */
  skin: z.number().int().min(0).max(5).optional(),
  hair: z.enum(["short", "long", "bun", "curly", "bald", "bob"]).optional(),
  hairColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  accessory: z.enum(["none", "glasses", "beard", "earrings"]).optional(),
  /**
   * Portrait photo (https). Shown instead of the illustration when it loads; the
   * illustration stays as the offline fallback and for moods.
   */
  photo: z
    .string()
    .url()
    .regex(/^https:\/\//, "photo must be https")
    .optional(),
});
export type Avatar = z.infer<typeof AvatarSchema>;

/**
 * What a persona is about, as a picture: the client draws it on their profile card.
 * Semantic on purpose, so scenarios never depend on an icon set.
 */
export const EmblemSchema = z.enum([
  "api",
  "ui",
  "data",
  "qa",
  "review",
  "deploy",
  "ai",
  "lead",
  "skeptic",
  "ideas",
  "metrics",
  "code",
  "product",
  "people",
  "finance",
  "mic",
  "systems",
  "chip",
  "design",
  "plan",
  "globe",
  "pager",
  "cloud",
]);
export type Emblem = z.infer<typeof EmblemSchema>;

export const STACK_MAX = 4;

export const PersonaIdSchema = z.string().regex(/^[a-z0-9-]+$/, "persona id must be a slug");

export const PersonaDefinitionSchema = z.object({
  id: PersonaIdSchema,
  name: z.string().min(1),
  role: LocalizedTextSchema,
  traits: z.object({
    tone: z.string().min(1),
    verbosity: z.enum(["brief", "normal", "expansive"]),
    assertiveness: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
    register: z.string().optional(),
    stance: z.string().optional(),
    quirks: z.array(z.string()).optional(),
  }),
  model: ModelRefSchema,
  voice: VoiceSchema.optional(),
  avatar: AvatarSchema.optional(),
  /** Their specialty, drawn on the profile card. */
  emblem: EmblemSchema.optional(),
  /** Tools or topics they bring, shown as chips (proper names: not translated). */
  stack: z.array(z.string().min(1).max(24)).max(STACK_MAX).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "color must be #rrggbb"),
});
export type PersonaDefinition = z.infer<typeof PersonaDefinitionSchema>;
