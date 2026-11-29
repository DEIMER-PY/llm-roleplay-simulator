import type { Language } from "./language.ts";
import type { Turn } from "./turn.ts";

export type StoredStatus = "live" | "ended" | "interrupted";

/** One row of the call history. */
export interface SessionSummary {
  id: string;
  scenarioId: string;
  language: Language;
  status: StoredStatus;
  createdAt: number;
  endedAt: number | null;
  /** Turns spoken (personas and user). */
  turns: number;
}

export interface StoredSession extends SessionSummary {
  transcript: Turn[];
  report: string;
}
