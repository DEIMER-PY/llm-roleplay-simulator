import { z } from "zod";
import { LocalizedTextSchema } from "./language.ts";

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
});
export type Avatar = z.infer<typeof AvatarSchema>;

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
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "color must be #rrggbb"),
});
export type PersonaDefinition = z.infer<typeof PersonaDefinitionSchema>;
