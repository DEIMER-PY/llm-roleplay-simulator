import { z } from "zod";
import { MoodSchema } from "./live.ts";

/** A persona id, or "user" for the human participant. */
export const SpeakerSchema = z.string().min(1);
export type Speaker = z.infer<typeof SpeakerSchema>;
export const USER = "user" as const;

export const TurnIntentSchema = z.enum([
  "ask",
  "rebut",
  "interrupt",
  "follow_up",
  "yield_to_user",
  "close",
  /** Introductions round: name, model, strengths and preferred role. */
  "introduce",
]);
export type TurnIntent = z.infer<typeof TurnIntentSchema>;

export const DirectorDecisionSchema = z.object({
  nextSpeaker: SpeakerSchema,
  addressing: SpeakerSchema.optional(),
  intent: TurnIntentSchema,
  reason: z.string(),
});
export type DirectorDecision = z.infer<typeof DirectorDecisionSchema>;

export const CallMetricsSchema = z.object({
  model: z.string(),
  ttftMs: z.number().nonnegative(),
  durationMs: z.number().nonnegative(),
  outputTokens: z.number().int().nonnegative().optional(),
});
export type CallMetrics = z.infer<typeof CallMetricsSchema>;

export const TurnSchema = z.object({
  id: z.string().min(1),
  speaker: SpeakerSchema,
  addressing: SpeakerSchema.optional(),
  intent: TurnIntentSchema,
  text: z.string(),
  startedAt: z.number(),
  endedAt: z.number(),
  error: z.string().optional(),
  metrics: CallMetricsSchema.optional(),
  mood: MoodSchema.optional(),
  /** The user cut this turn short; `text` holds what was said until then. */
  interrupted: z.boolean().optional(),
});
export type Turn = z.infer<typeof TurnSchema>;
