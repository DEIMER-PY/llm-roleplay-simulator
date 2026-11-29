import {
  type Language,
  MEMORY_PROMPT_MAX,
  type MemoryNote,
  type MemoryNoteInput,
  type ModelRef,
  type Reaction,
  type ScenarioDefinition,
  type SessionEvent,
  type SessionSummary,
  speakingBudgetMs,
  type Turn,
} from "@sim/contracts";
import {
  type Clock,
  collectText,
  composeMemoryPrompt,
  HeuristicDirector,
  type IdFactory,
  type LlmPort,
  NotUsersTurnError,
  OUTPUT_TOKENS,
  parseMemoryNotes,
  ResilientDirector,
  type Round,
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
  /** The concrete model behind a scenario model ref, for introductions. */
  modelLabel?: (model: ModelRef) => string;
  /** Waits between turns; injectable so tests do not sleep. */
  pause?: (ms: number) => Promise<void>;
}

/** Pause between turns when the client is not speaking them aloud. */
export const TEXT_PAUSE_MS = 600;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface CreateOptions {
  /** Today's agenda; required by scenarios with `topicRequired`. */
  topic?: string;
  /** The client reads turns aloud from the start (see `setPacing`). */
  voice?: boolean;
}

export interface SessionState {
  sessionId: string;
  scenarioId: string;
  language: Language;
  status: SessionStatus;
  transcript: readonly Turn[];
  report: string;
  lastSeq: number;
  topic?: string;
}

interface LiveSession {
  scenario: ScenarioDefinition;
  language: Language;
  engine: SessionEngine;
  events: SessionEvent[];
  waiters: Set<() => void>;
  running: Promise<void>;
  /** The client speaks turns aloud and acks each one when done. */
  voice: boolean;
  /** The turn the call is waiting on, and how to stop waiting early. */
  pacing?: { turnId: string; release: () => void };
}

/**
 * Owns sessions. Live ones run a SessionEngine whose events go to an in-memory log (for
 * subscribers following live) and to the store (history). Finished sessions are served
 * straight from the store, so a replay looks exactly like the original call.
 */
export class SessionHub {
  private readonly live = new Map<string, LiveSession>();
  /** Team memory being extracted from sessions that just ended. */
  private readonly memorizing = new Map<string, { scenarioId: string; job: Promise<void> }>();

  constructor(private readonly deps: SessionHubDeps) {}

  create(
    scenarioId: string,
    language: Language,
    { topic, voice = false }: CreateOptions = {},
  ): { sessionId: string } {
    const scenario = findScenario(scenarioId);
    if (!scenario) throw new HubError("NOT_FOUND", `unknown scenario: ${scenarioId}`);
    if (!scenario.languages.includes(language)) {
      throw new HubError("BAD_REQUEST", `scenario ${scenarioId} does not support ${language}`);
    }
    if (scenario.topicRequired && !topic) {
      throw new HubError("BAD_REQUEST", `scenario ${scenarioId} needs an agenda`);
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
            this.remember(sessionId, scenario, language, engine.transcript);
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
      memory: store
        .memory(scenarioId, MEMORY_PROMPT_MAX)
        .reverse()
        .map((n) => n.text),
      modelLabel: this.deps.modelLabel,
    });
    const session: LiveSession = {
      scenario,
      language,
      engine,
      events,
      waiters,
      running: Promise.resolve(),
      voice,
    };
    this.live.set(sessionId, session);
    if (topic) engine.setTopic(topic);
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
        topic: r.engine.topic,
      };
    }
    const stored = this.deps.store.session(sessionId);
    if (!stored) throw new HubError("NOT_FOUND", `unknown session: ${sessionId}`);
    const events = this.deps.store.events(sessionId);
    const agenda = events.findLast((e) => e.type === "topic.changed");
    return {
      sessionId,
      scenarioId: stored.scenarioId,
      language: stored.language,
      status: "ended",
      transcript: stored.transcript,
      report: stored.report,
      lastSeq: events.length,
      topic: agenda?.type === "topic.changed" ? agenda.topic : undefined,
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

  /** Speaks now, or cuts in: words said mid-turn are recorded at the next turn boundary. */
  say(sessionId: string, text: string): void {
    const r = this.getLive(sessionId);
    try {
      r.engine.submitUserTurn(text);
    } catch (err) {
      if (err instanceof NotUsersTurnError) throw new HubError("CONFLICT", err.message);
      throw err;
    }
    this.resume(r);
  }

  raiseHand(sessionId: string): boolean {
    return this.getLive(sessionId).engine.raiseHand();
  }

  /** Changes the agenda live; the host picks it up on the next turn. */
  setTopic(sessionId: string, topic: string): void {
    const r = this.getLive(sessionId);
    r.engine.setTopic(topic);
    this.resume(r);
  }

  /** Cuts off the persona speaking; true when a turn was in flight. */
  interrupt(sessionId: string): boolean {
    const r = this.getLive(sessionId);
    const interrupted = r.engine.interrupt();
    this.resume(r);
    return interrupted;
  }

  /** Runs a round the director stays out of (introductions). */
  startRound(sessionId: string, round: Round): void {
    const r = this.getLive(sessionId);
    r.engine.startRound(round);
    this.resume(r);
  }

  /**
   * The scenario's team memory, newest first; `pending` while a call that just ended is
   * still being written down, so a screen can say so and look again.
   */
  memory(scenarioId: string): { notes: MemoryNote[]; pending: boolean } {
    this.scenario(scenarioId);
    const pending = [...this.memorizing.values()].some((m) => m.scenarioId === scenarioId);
    return { notes: this.deps.store.memory(scenarioId), pending };
  }

  addMemory(scenarioId: string, note: MemoryNoteInput): MemoryNote | undefined {
    this.scenario(scenarioId);
    return this.storeNotes(scenarioId, [note])[0];
  }

  removeMemory(id: string): void {
    if (!this.deps.store.removeMemory(id)) throw new HubError("NOT_FOUND", `unknown note: ${id}`);
  }

  clearMemory(scenarioId: string): number {
    this.scenario(scenarioId);
    return this.deps.store.clearMemory(scenarioId);
  }

  react(sessionId: string, reaction: Reaction): void {
    this.getLive(sessionId).engine.react(reaction);
  }

  /** The client finished reading `turnId` aloud: the next persona may speak. */
  ack(sessionId: string, turnId: string): void {
    const r = this.getLive(sessionId);
    if (r.pacing?.turnId === turnId) r.pacing.release();
  }

  /** With voice on, each turn waits for the client's ack (or a timeout) before the next. */
  setPacing(sessionId: string, voice: boolean): void {
    const r = this.getLive(sessionId);
    r.voice = voice;
    if (!voice) r.pacing?.release();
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
    r.pacing?.release();
    const ending = r.engine.end().catch((err: unknown) => {
      console.error("[session] end failed", err);
    });
    r.running = Promise.all([r.running, ending]).then(() => undefined);
    return r.running.then(() => this.memorizing.get(sessionId)?.job);
  }

  /** Resolves once the session has stopped generating (waiting for the user or ended). */
  idle(sessionId: string): Promise<void> {
    const r = this.live.get(sessionId);
    if (r) return r.running.then(() => this.memorizing.get(sessionId)?.job);
    this.state(sessionId); // NOT_FOUND for unknown ids
    return this.memorizing.get(sessionId)?.job ?? Promise.resolve();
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

  private scenario(scenarioId: string): ScenarioDefinition {
    const scenario = findScenario(scenarioId);
    if (!scenario) throw new HubError("NOT_FOUND", `unknown scenario: ${scenarioId}`);
    return scenario;
  }

  private storeNotes(scenarioId: string, notes: readonly MemoryNoteInput[]): MemoryNote[] {
    return this.deps.store.addMemory(scenarioId, notes, {
      createdAt: this.deps.clock.now(),
      newId: this.deps.newId,
    });
  }

  /**
   * After a meeting, the report model writes down what the team should remember (who is
   * who, who owns what, decisions). Best effort: a failure only loses the notes.
   */
  private remember(
    sessionId: string,
    scenario: ScenarioDefinition,
    language: Language,
    transcript: readonly Turn[],
  ): void {
    const model = this.deps.reporter?.();
    if (!model || scenario.kind !== "meeting" || !transcript.some((t) => t.speaker !== "user")) {
      return;
    }
    const known = this.deps.store.memory(scenario.id, MEMORY_PROMPT_MAX).map((n) => n.text);
    const job = collectText(
      this.deps.llm.streamText({
        model,
        messages: composeMemoryPrompt({ scenario, language, transcript, known }),
        maxOutputTokens: OUTPUT_TOKENS.memory,
      }),
    )
      .then((reply) => {
        this.storeNotes(scenario.id, parseMemoryNotes(reply));
      })
      .catch((err: unknown) => console.error("[memory] extraction failed", err))
      .finally(() => this.memorizing.delete(sessionId));
    this.memorizing.set(sessionId, { scenarioId: scenario.id, job });
  }

  private getLive(sessionId: string): LiveSession {
    const r = this.live.get(sessionId);
    if (r) return r;
    if (this.deps.store.session(sessionId)) {
      throw new HubError("CONFLICT", "this session has already ended");
    }
    throw new HubError("NOT_FOUND", `unknown session: ${sessionId}`);
  }

  /** Stops waiting on the current pause and makes sure the call is moving. */
  private resume(r: LiveSession): void {
    r.pacing?.release();
    this.kick(r);
  }

  private kick(r: LiveSession): void {
    r.running = r.running
      .then(() => this.drive(r))
      .catch((err: unknown) => {
        console.error("[session] step failed", err);
      });
  }

  /** Runs turns until the user has the floor, pausing between them like a real call. */
  private async drive(r: LiveSession): Promise<void> {
    while (r.engine.status === "running") {
      const before = r.engine.transcript.length;
      await r.engine.step();
      const turn = r.engine.transcript.at(-1);
      const spoke = r.engine.transcript.length > before && turn && turn.speaker !== "user";
      if (spoke && r.engine.status === "running") await this.pace(r, turn);
    }
  }

  private async pace(r: LiveSession, turn: Turn): Promise<void> {
    const pause = this.deps.pause ?? sleep;
    const ms = r.voice ? speakingBudgetMs(turn.text) : TEXT_PAUSE_MS;
    await new Promise<void>((release) => {
      r.pacing = { turnId: turn.id, release };
      pause(ms).then(release, release);
    });
    r.pacing = undefined;
  }
}
