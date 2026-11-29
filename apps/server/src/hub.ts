import type {
  Language,
  ModelRef,
  ScenarioDefinition,
  SessionEvent,
  SessionSummary,
  Turn,
} from "@sim/contracts";
import {
  type Clock,
  HeuristicDirector,
  type IdFactory,
  type LlmPort,
  NotUsersTurnError,
  ResilientDirector,
  SessionEngine,
  type SessionStatus,
} from "@sim/core";
import { findScenario } from "@sim/scenarios";
import type { DirectorChoice } from "./llm-runtime.ts";
import type { SessionStorePort } from "./ports.ts";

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
  /** Asked per session, so a settings change applies to the next call. */
  director: () => DirectorChoice;
  /** Writes the end-of-session report; return undefined to end sessions without one. */
  reporter?: () => ModelRef | undefined;
  store: SessionStorePort;
  clock: Clock;
  newId: IdFactory;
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

interface LiveSession {
  scenario: ScenarioDefinition;
  language: Language;
  engine: SessionEngine;
  events: SessionEvent[];
  waiters: Set<() => void>;
  running: Promise<void>;
}

/**
 * Owns sessions. Live ones run a SessionEngine whose events go to an in-memory log (for
 * subscribers following live) and to the store (history). Finished sessions are served
 * straight from the store, so a replay looks exactly like the original call.
 */
export class SessionHub {
  private readonly live = new Map<string, LiveSession>();

  constructor(private readonly deps: SessionHubDeps) {}

  create(scenarioId: string, language: Language): { sessionId: string } {
    const scenario = findScenario(scenarioId);
    if (!scenario) throw new HubError("NOT_FOUND", `unknown scenario: ${scenarioId}`);
    if (!scenario.languages.includes(language)) {
      throw new HubError("BAD_REQUEST", `scenario ${scenarioId} does not support ${language}`);
    }
    const { store, clock } = this.deps;
    const sessionId = this.deps.newId();
    store.createSession({ id: sessionId, scenarioId, language, createdAt: clock.now() });

    const events: SessionEvent[] = [];
    const waiters = new Set<() => void>();
    const choice = this.deps.director();
    const engine: SessionEngine = new SessionEngine({
      scenario,
      language,
      director: new ResilientDirector(choice.policy, new HeuristicDirector(), choice.source),
      llm: this.deps.llm,
      publisher: {
        publish: (event) => {
          events.push(event);
          store.appendEvent(sessionId, event);
          if (event.type === "session.ended") {
            store.finish(sessionId, {
              endedAt: clock.now(),
              transcript: engine.transcript,
              report: engine.report,
            });
            // From now on the store serves it; live subscribers keep their own reference.
            this.live.delete(sessionId);
          }
          for (const wake of [...waiters]) wake();
          waiters.clear();
        },
      },
      clock,
      newId: this.deps.newId,
      reporter: this.deps.reporter?.(),
    });
    const session: LiveSession = {
      scenario,
      language,
      engine,
      events,
      waiters,
      running: Promise.resolve(),
    };
    this.live.set(sessionId, session);
    this.kick(session);
    return { sessionId };
  }

  state(sessionId: string): SessionState {
    const r = this.live.get(sessionId);
    if (r) {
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
    const stored = this.deps.store.session(sessionId);
    if (!stored) throw new HubError("NOT_FOUND", `unknown session: ${sessionId}`);
    return {
      sessionId,
      scenarioId: stored.scenarioId,
      language: stored.language,
      status: "ended",
      transcript: stored.transcript,
      report: stored.report,
      lastSeq: this.deps.store.events(sessionId).length,
    };
  }

  history(limit?: number): SessionSummary[] {
    return this.deps.store.list(limit);
  }

  remove(sessionId: string): void {
    if (this.live.has(sessionId)) {
      throw new HubError("CONFLICT", "end the session before deleting it");
    }
    if (!this.deps.store.remove(sessionId)) {
      throw new HubError("NOT_FOUND", `unknown session: ${sessionId}`);
    }
  }

  say(sessionId: string, text: string): void {
    const r = this.getLive(sessionId);
    try {
      r.engine.submitUserTurn(text);
    } catch (err) {
      if (err instanceof NotUsersTurnError) throw new HubError("CONFLICT", err.message);
      throw err;
    }
    this.kick(r);
  }

  raiseHand(sessionId: string): boolean {
    return this.getLive(sessionId).engine.raiseHand();
  }

  /**
   * Ends the session after the in-flight turn (the engine serializes it) and writes the
   * report. Resolves once the session has fully ended. Ending a stored session is a no-op.
   */
  end(sessionId: string): Promise<void> {
    const r = this.live.get(sessionId);
    if (!r) {
      this.state(sessionId); // throws NOT_FOUND for unknown ids
      return Promise.resolve();
    }
    const ending = r.engine.end().catch((err: unknown) => {
      console.error("[session] end failed", err);
    });
    r.running = Promise.all([r.running, ending]).then(() => undefined);
    return r.running;
  }

  /** Resolves once the session has stopped generating (waiting for the user or ended). */
  idle(sessionId: string): Promise<void> {
    const r = this.live.get(sessionId);
    if (r) return r.running;
    this.state(sessionId); // NOT_FOUND for unknown ids
    return Promise.resolve();
  }

  /** Replays events with seq > afterSeq, then follows live ones until aborted or ended. */
  async *events(
    sessionId: string,
    afterSeq: number,
    signal?: AbortSignal,
  ): AsyncGenerator<SessionEvent> {
    const r = this.live.get(sessionId);
    if (!r) {
      this.state(sessionId); // NOT_FOUND for unknown ids
      for (const event of this.deps.store.events(sessionId, afterSeq)) {
        if (signal?.aborted) return;
        yield event;
      }
      return;
    }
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

  private getLive(sessionId: string): LiveSession {
    const r = this.live.get(sessionId);
    if (r) return r;
    if (this.deps.store.session(sessionId)) {
      throw new HubError("CONFLICT", "this session has already ended");
    }
    throw new HubError("NOT_FOUND", `unknown session: ${sessionId}`);
  }

  private kick(r: LiveSession): void {
    r.running = r.running
      .then(() => r.engine.runUntilUser())
      .catch((err: unknown) => {
        console.error("[session] step failed", err);
      });
  }
}
