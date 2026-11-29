import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  type Language,
  type MemoryNote,
  type MemoryNoteInput,
  MemoryNoteSchema,
  type SessionEvent,
  SessionEventSchema,
  type SessionSummary,
  type StoredSession,
  type StoredStatus,
  type Turn,
  TurnSchema,
} from "@sim/contracts";
import { z } from "zod";
import type { SessionStorePort } from "./ports.ts";

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS sessions (
    id          TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    language    TEXT NOT NULL,
    status      TEXT NOT NULL,
    created_at  INTEGER NOT NULL,
    ended_at    INTEGER,
    transcript  TEXT NOT NULL DEFAULT '[]',
    report      TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS events (
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    seq        INTEGER NOT NULL,
    type       TEXT NOT NULL,
    body       TEXT NOT NULL,
    PRIMARY KEY (session_id, seq)
  );
  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS memory (
    id          TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    kind        TEXT NOT NULL,
    text        TEXT NOT NULL,
    norm        TEXT NOT NULL,
    created_at  INTEGER NOT NULL,
    UNIQUE (scenario_id, norm)
  );
`;

/** Same note regardless of case, accents, spacing or a final period. */
const normalizeNote = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.!\s]+$/, "")
    .trim();

const toNote = (r: Record<string, unknown>): MemoryNote =>
  MemoryNoteSchema.parse({
    id: r.id,
    scenarioId: r.scenario_id,
    kind: r.kind,
    text: r.text,
    createdAt: Number(r.created_at),
  });

const SUMMARY = `
  SELECT s.id, s.scenario_id, s.language, s.status, s.created_at, s.ended_at,
    (SELECT COUNT(*) FROM events e
      WHERE e.session_id = s.id AND e.type IN ('turn.ended', 'user.spoke')) AS turns
  FROM sessions s`;

const toSummary = (r: Record<string, unknown>): SessionSummary => ({
  id: String(r.id),
  scenarioId: String(r.scenario_id),
  language: r.language as Language,
  status: r.status as StoredStatus,
  createdAt: Number(r.created_at),
  endedAt: r.ended_at === null ? null : Number(r.ended_at),
  turns: Number(r.turns),
});

/**
 * Durable session history and settings in one SQLite file, through Node's built-in driver
 * (no native addon to compile, works inside a single-file executable). Tests use ":memory:".
 */
export class SessionStore implements SessionStorePort {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.db.exec(SCHEMA);
  }

  createSession(s: { id: string; scenarioId: string; language: Language; createdAt: number }) {
    this.db
      .prepare(
        "INSERT INTO sessions (id, scenario_id, language, status, created_at) VALUES (?, ?, ?, 'live', ?)",
      )
      .run(s.id, s.scenarioId, s.language, s.createdAt);
  }

  appendEvent(sessionId: string, event: SessionEvent) {
    this.db
      .prepare("INSERT INTO events (session_id, seq, type, body) VALUES (?, ?, ?, ?)")
      .run(sessionId, event.seq, event.type, JSON.stringify(event));
  }

  /** Marks a session finished and keeps its final transcript and report. */
  finish(
    sessionId: string,
    data: { endedAt: number; transcript: readonly Turn[]; report: string },
  ) {
    this.db
      .prepare(
        "UPDATE sessions SET status = 'ended', ended_at = ?, transcript = ?, report = ? WHERE id = ?",
      )
      .run(data.endedAt, JSON.stringify(data.transcript), data.report, sessionId);
  }

  /**
   * Sessions still "live" belonged to a previous run of the server that stopped mid-call.
   * Each gets a closing `session.ended` (aborted) so replays end cleanly.
   */
  closeInterrupted(now: number): number {
    const rows = this.db
      .prepare(
        "SELECT s.id, COALESCE(MAX(e.seq), 0) AS last FROM sessions s LEFT JOIN events e ON e.session_id = s.id WHERE s.status = 'live' GROUP BY s.id",
      )
      .all();
    for (const r of rows) {
      const id = String(r.id);
      this.appendEvent(id, { type: "session.ended", reason: "aborted", seq: Number(r.last) + 1 });
      this.db
        .prepare("UPDATE sessions SET status = 'interrupted', ended_at = ? WHERE id = ?")
        .run(now, id);
    }
    return rows.length;
  }

  events(sessionId: string, afterSeq = 0): SessionEvent[] {
    return this.db
      .prepare("SELECT body FROM events WHERE session_id = ? AND seq > ? ORDER BY seq")
      .all(sessionId, afterSeq)
      .map((r: Record<string, unknown>) => SessionEventSchema.parse(JSON.parse(String(r.body))));
  }

  session(sessionId: string): StoredSession | undefined {
    const row = this.db.prepare(`${SUMMARY} WHERE s.id = ?`).get(sessionId);
    if (!row) return undefined;
    const extra = this.db
      .prepare("SELECT transcript, report FROM sessions WHERE id = ?")
      .get(sessionId) as { transcript: string; report: string };
    return {
      ...toSummary(row),
      transcript: z.array(TurnSchema).parse(JSON.parse(extra.transcript)),
      report: extra.report,
    };
  }

  list(limit = 50): SessionSummary[] {
    return this.db
      .prepare(`${SUMMARY} ORDER BY s.created_at DESC LIMIT ?`)
      .all(limit)
      .map(toSummary);
  }

  remove(sessionId: string): boolean {
    return this.db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId).changes > 0;
  }

  getSetting<T>(key: string, schema: z.ZodType<T>): T | undefined {
    const row = this.db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
    if (!row) return undefined;
    const parsed = schema.safeParse(JSON.parse(String(row.value)));
    return parsed.success ? parsed.data : undefined;
  }

  setSetting(key: string, value: unknown) {
    this.db
      .prepare(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      )
      .run(key, JSON.stringify(value));
  }

  addMemory(
    scenarioId: string,
    notes: readonly MemoryNoteInput[],
    stamp: { createdAt: number; newId: () => string },
  ): MemoryNote[] {
    const insert = this.db.prepare(
      "INSERT OR IGNORE INTO memory (id, scenario_id, kind, text, norm, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    );
    const added: MemoryNote[] = [];
    for (const n of notes) {
      const note = { id: stamp.newId(), scenarioId, ...n, createdAt: stamp.createdAt };
      const changes = insert.run(
        note.id,
        scenarioId,
        n.kind,
        n.text,
        normalizeNote(n.text),
        stamp.createdAt,
      ).changes;
      if (changes > 0) added.push(note);
    }
    return added;
  }

  memory(scenarioId: string, limit = 200): MemoryNote[] {
    return this.db
      .prepare(
        "SELECT * FROM memory WHERE scenario_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?",
      )
      .all(scenarioId, limit)
      .map(toNote);
  }

  removeMemory(id: string): boolean {
    return this.db.prepare("DELETE FROM memory WHERE id = ?").run(id).changes > 0;
  }

  clearMemory(scenarioId: string): number {
    return Number(
      this.db.prepare("DELETE FROM memory WHERE scenario_id = ?").run(scenarioId).changes,
    );
  }

  close() {
    this.db.close();
  }
}
