import { z } from "zod";

/** How a persona feels while saying a turn; drives the avatar's expression. */
export const MOODS = [
  "neutral",
  "happy",
  "amused",
  "thinking",
  "skeptical",
  "surprised",
  "concerned",
  "annoyed",
] as const;
export const MoodSchema = z.enum(MOODS);
export type Mood = z.infer<typeof MoodSchema>;

/** Quick reactions the user can send during a call. */
export const ReactionSchema = z.enum(["👍", "👏", "😂", "🤔"]);
export type Reaction = z.infer<typeof ReactionSchema>;

/** Today's agenda, set when the call starts or changed during it. */
export const TOPIC_MAX = 280;
export const TopicSchema = z.string().trim().min(1).max(TOPIC_MAX);
