import { z } from "zod";
import { MoodSchema, ReactionSchema, TopicSchema } from "./live.ts";
import {
  CallMetricsSchema,
  DirectorDecisionSchema,
  SpeakerSchema,
  TurnIntentSchema,
} from "./turn.ts";

const base = { seq: z.number().int().positive() };

export const SessionEventSchema = z.discriminatedUnion("type", [
  z.object({
    ...base,
    type: z.literal("turn.started"),
    turnId: z.string(),
    speaker: SpeakerSchema,
    addressing: SpeakerSchema.optional(),
    intent: TurnIntentSchema,
  }),
  z.object({ ...base, type: z.literal("turn.delta"), turnId: z.string(), text: z.string() }),
  z.object({
    ...base,
    type: z.literal("turn.ended"),
    turnId: z.string(),
    metrics: CallMetricsSchema.optional(),
    error: z.string().optional(),
  }),
  z.object({
    ...base,
    type: z.literal("director.decided"),
    decision: DirectorDecisionSchema,
    source: z.enum(["llm", "heuristic"]),
  }),
  z.object({ ...base, type: z.literal("turn.mood"), turnId: z.string(), mood: MoodSchema }),
  /** The user cut the turn short; a turn.ended follows. */
  z.object({ ...base, type: z.literal("turn.interrupted"), turnId: z.string() }),
  z.object({ ...base, type: z.literal("topic.changed"), topic: TopicSchema }),
  z.object({ ...base, type: z.literal("user.reacted"), reaction: ReactionSchema }),
  z.object({ ...base, type: z.literal("hand.raised") }),
  z.object({ ...base, type: z.literal("user.spoke"), turnId: z.string(), text: z.string() }),
  z.object({
    ...base,
    type: z.literal("session.ended"),
    reason: z.enum(["max_turns", "closed", "aborted"]),
  }),
  /** Final report (evaluation, debate summary, glossary or benchmark verdict), streamed. */
  z.object({ ...base, type: z.literal("report.delta"), text: z.string() }),
  z.object({ ...base, type: z.literal("report.ended"), error: z.string().optional() }),
]);
export type SessionEvent = z.infer<typeof SessionEventSchema>;
/** Distributive Omit so each union member keeps its own fields. */
export type SessionEventInput = SessionEvent extends infer E
  ? E extends SessionEvent
    ? Omit<E, "seq">
    : never
  : never;
