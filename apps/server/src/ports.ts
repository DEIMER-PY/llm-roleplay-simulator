import type { Language, SessionEvent, SessionSummary, StoredSession, Turn } from "@sim/contracts";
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
}
