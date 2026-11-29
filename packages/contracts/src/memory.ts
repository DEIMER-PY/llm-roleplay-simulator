import { z } from "zod";

/** What a note remembers: who is on the team, who owns what, what was decided, other facts. */
export const MemoryKindSchema = z.enum(["member", "role", "decision", "fact"]);
export type MemoryKind = z.infer<typeof MemoryKindSchema>;

export const MEMORY_TEXT_MAX = 300;

/** A note as written by the user or extracted from a finished call. */
export const MemoryNoteInputSchema = z.object({
  kind: MemoryKindSchema,
  text: z.string().trim().min(1).max(MEMORY_TEXT_MAX),
});
export type MemoryNoteInput = z.infer<typeof MemoryNoteInputSchema>;

/** Team memory is kept per scenario and fed to the next calls of that scenario. */
export const MemoryNoteSchema = MemoryNoteInputSchema.extend({
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  createdAt: z.number(),
});
export type MemoryNote = z.infer<typeof MemoryNoteSchema>;

/** Notes extracted from one call, and notes given to a call's prompts. */
export const MEMORY_EXTRACT_MAX = 12;
export const MEMORY_PROMPT_MAX = 30;
