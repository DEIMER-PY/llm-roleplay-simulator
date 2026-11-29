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

/**
 * The longest a text may take to be read aloud (about 100 words a minute, capped at
 * 30 s). The server waits this long for a client's "done reading" before moving on, and
 * the client gives up on a voice that never reports its end after the same time.
 */
export function speakingBudgetMs(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.min(30_000, 1000 + words * 600);
}
