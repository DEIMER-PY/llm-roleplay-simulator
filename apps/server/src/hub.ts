import type { Language, ModelRef, ScenarioDefinition, SessionEvent, Turn } from "@sim/contracts";
import {
  type Clock,
  type DirectorPolicy,
  HeuristicDirector,
  type IdFactory,
  type LlmPort,
  NotUsersTurnError,
  ResilientDirector,
  SessionEngine,
  type SessionStatus,
} from "@sim/core";
import { findScenario } from "@sim/scenarios";

export type HubErrorCode = "NOT_FOUND" | "BAD_REQUEST" | "CONFLICT";

export class HubError extends Error {
  constructor(
    readonly code: HubErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "HubError";
  }
}

export interface SessionHubDeps {
  llm: LlmPort;
  director: DirectorPolicy;
  directorSource: "llm" | "heuristic";
  clock: Clock;
  newId: IdFactory;
  /** Writes the end-of-session report; omit to end sessions without one. */
  reporter?: ModelRef;
}

export interface SessionState {
  sessionId: string;
  scenarioId: string;
  language: Language;
  status: SessionStatus;
  transcript: readonly Turn[];
  report: string;
  lastSeq: number;
}

interface SessionRecord {
  scenario: ScenarioDefinition;
  language: Language;
  engine: SessionEngine;
  events: SessionEvent[];
  waiters: Set<() => void>;
  running: Promise<void>;
}

/**
 * Owns live sessions: wires each SessionEngine to an append-only event log that any
 * number of subscribers can replay from a given seq and then follow live.
 */
export class SessionHub {
  private readonly sessions = new Map<string, SessionRecord>();

  constructor(private readonly deps: SessionHubDeps) {}

  create(scenarioId: string, language: Language): { sessionId: string } {
    const scenario = findScenario(scenarioId);
    if (!scenario) throw new HubError("NOT_FOUND", `unknown scenario: ${scenarioId}`);
    if (!scenario.languages.includes(language)) {
      throw new HubError("BAD_REQUEST", `scenario ${scenarioId} does not support ${language}`);
    }
    const sessionId = this.deps.newId();
    const events: SessionEvent[] = [];
    const waiters = new Set<() => void>();
    const engine = new SessionEngine({
      scenario,
      language,
      director: new ResilientDirector(
        this.deps.director,
        new HeuristicDirector(),
        this.deps.directorSource,
      ),
      llm: this.deps.llm,
      publisher: {
        publish: (event) => {
          events.push(event);
          for (const wake of [...waiters]) wake();
          waiters.clear();
        },
      },
      clock: this.deps.clock,
      newId: this.deps.newId,
      reporter: this.deps.reporter,
    });
    const record: SessionRecord = {
      scenario,
      language,
      engine,
      events,
      waiters,
      running: Promise.resolve(),
    };
    this.sessions.set(sessionId, record);
    this.kick(record);
    return { sessionId };
  }

  state(sessionId: string): SessionState {
    const r = this.get(sessionId);
    return {
      sessionId,
      scenarioId: r.scenario.id,
      language: r.language,
      status: r.engine.status,
      transcript: r.engine.transcript,
      report: r.engine.report,
      lastSeq: r.events.length,
    };
  }

  say(sessionId: string, text: string): void {
    const r = this.get(sessionId);
    try {
      r.engine.submitUserTurn(text);
    } catch (err) {
      if (err instanceof NotUsersTurnError) throw new HubError("CONFLICT", err.message);
      throw err;
    }
    this.kick(r);
  }

  raiseHand(sessionId: string): boolean {
    return this.get(sessionId).engine.raiseHand();
  }

  /**
   * Ends the session after the in-flight turn (the engine serializes it) and writes the
   * report. Resolves once the session has fully ended.
   */
  end(sessionId: string): Promise<void> {
    const r = this.get(sessionId);
    const ending = r.engine.end().catch((err: unknown) => {
      console.error("[session] end failed", err);
    });
    r.running = Promise.all([r.running, ending]).then(() => undefined);
    return r.running;
  }

  /** Resolves once the session has stopped generating (waiting for the user or ended). */
  idle(sessionId: string): Promise<void> {
    return this.get(sessionId).running;
  }

  /** Replays events with seq > afterSeq, then follows live ones until aborted or ended. */
  async *events(
    sessionId: string,
    afterSeq: number,
    signal?: AbortSignal,
  ): AsyncGenerator<SessionEvent> {
    const r = this.get(sessionId);
    let next = Math.max(0, afterSeq); // seq is 1-based and gap-free: events[seq - 1]
    while (!signal?.aborted) {
      while (next < r.events.length) {
        const event = r.events[next++];
        if (event) yield event;
        if (signal?.aborted) return;
      }
      if (r.engine.status === "ended") return;
      await new Promise<void>((resolve) => {
        r.waiters.add(resolve);
        signal?.addEventListener("abort", () => resolve(), { once: true });
      });
    }
  }

  private get(sessionId: string): SessionRecord {
    const r = this.sessions.get(sessionId);
    if (!r) throw new HubError("NOT_FOUND", `unknown session: ${sessionId}`);
    return r;
  }

  private kick(r: SessionRecord): void {
    r.running = r.running
      .then(() => r.engine.runUntilUser())
      .catch((err: unknown) => {
        console.error("[session] step failed", err);
      });
  }
}
