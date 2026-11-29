import type {
  Language,
  MemoryNote,
  MemoryNoteInput,
  SessionEvent,
  SessionSummary,
  StoredSession,
  Turn,
} from "@sim/contracts";
import type { z } from "zod";

/**
 * Persistence as the hub and the LLM runtime see it. Kept free of Node APIs so the
 * router's types (imported by the client) never pull in the SQLite driver.
 */
export interface SessionStorePort {
  createSession(s: { id: string; scenarioId: string; language: Language; createdAt: number }): void;
  appendEvent(sessionId: string, event: SessionEvent): void;
  finish(
    sessionId: string,
    data: { endedAt: number; transcript: readonly Turn[]; report: string },
  ): void;
  events(sessionId: string, afterSeq?: number): SessionEvent[];
  session(sessionId: string): StoredSession | undefined;
  list(limit?: number): SessionSummary[];
  remove(sessionId: string): boolean;
  getSetting<T>(key: string, schema: z.ZodType<T>): T | undefined;
  setSetting(key: string, value: unknown): void;
  /** Stores notes for a scenario, skipping ones it already has; returns the new ones. */
  addMemory(
    scenarioId: string,
    notes: readonly MemoryNoteInput[],
    stamp: { createdAt: number; newId: () => string },
  ): MemoryNote[];
  /** A scenario's notes, newest first. */
  memory(scenarioId: string, limit?: number): MemoryNote[];
  removeMemory(id: string): boolean;
  clearMemory(scenarioId: string): number;
}
