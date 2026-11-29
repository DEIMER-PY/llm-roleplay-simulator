import {
  type CallMetrics,
  type DirectorDecision,
  type Language,
  type ModelRef,
  type PersonaDefinition,
  type ScenarioDefinition,
  type SessionEventInput,
  type Speaker,
  type Turn,
  USER,
} from "@sim/contracts";
import type { ResilientDirector } from "../director/resilient.ts";
import { NotUsersTurnError } from "../errors.ts";
import type { Clock, EventPublisher, IdFactory, LlmPort, LlmStream } from "../ports.ts";
import { composePrompt } from "../prompt/composer.ts";
import { composeReportPrompt } from "../prompt/report.ts";
import { Floor } from "./floor.ts";

export type SessionStatus = "running" | "awaiting_user" | "closing" | "ended";
type EndReason = "max_turns" | "closed";

interface GenerationResult {
  text: string;
  metrics?: CallMetrics;
  error?: string;
}

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

export interface SessionEngineDeps {
  scenario: ScenarioDefinition;
  language: Language;
  director: ResilientDirector;
  llm: LlmPort;
  publisher: EventPublisher;
  clock: Clock;
  newId: IdFactory;
  /** Model that writes the end-of-session report; without it the session ends silently. */
  reporter?: ModelRef;
}

/**
 * Runs one session: asks the director who speaks next, gives that persona the floor,
 * streams its reply as events, and stops whenever the user is due or the session ends.
 */
export class SessionEngine {
  private readonly turns: Turn[] = [];
  private readonly floor = new Floor();
  private currentStatus: SessionStatus = "running";
  private handRaised = false;
  private seq = 0;
  private queue: Promise<void> = Promise.resolve();
  private reportText = "";

  constructor(private readonly deps: SessionEngineDeps) {}

  get transcript(): readonly Turn[] {
    return this.turns;
  }

  get status(): SessionStatus {
    return this.currentStatus;
  }

  /** Final report text (empty until/unless a reporter produced one). */
  get report(): string {
    return this.reportText;
  }

  get floorHolder(): Speaker | null {
    return this.floor.holder;
  }

  /** Returns false (and emits nothing) when the user cannot take the floor right now. */
  raiseHand(): boolean {
    if (this.deps.scenario.userRole === "observer" || this.currentStatus !== "running") {
      return false;
    }
    this.handRaised = true;
    this.emit({ type: "hand.raised" });
    return true;
  }

  submitUserTurn(text: string): Turn {
    if (this.currentStatus !== "awaiting_user") throw new NotUsersTurnError(this.currentStatus);
    const now = this.deps.clock.now();
    const turn: Turn = {
      id: this.deps.newId(),
      speaker: USER,
      intent: "follow_up",
      text,
      startedAt: now,
      endedAt: now,
    };
    this.turns.push(turn);
    this.handRaised = false;
    this.currentStatus = "running";
    this.emit({ type: "user.spoke", turnId: turn.id, text });
    return turn;
  }

  /** Runs one director decision + turn. Concurrent calls are queued, never interleaved. */
  step(): Promise<void> {
    return this.enqueue(() => this.runStep());
  }

  /** Ends the session on the user's request, after any in-flight turn. Idempotent. */
  end(): Promise<void> {
    return this.enqueue(() => this.finish("closed"));
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const run = this.queue.then(task);
    this.queue = run.catch(() => {}); // a failed task must not block the following ones
    return run;
  }

  async runUntilUser(): Promise<void> {
    while (this.currentStatus === "running") await this.step();
  }

  private async runStep(): Promise<void> {
    if (this.currentStatus !== "running") return;
    const { scenario, language } = this.deps;
    const { decision, source } = await this.deps.director.decide({
      scenario,
      language,
      transcript: this.turns,
      handRaised: this.handRaised,
    });
    this.emit({ type: "director.decided", decision, source });

    if (decision.intent === "close") {
      await this.finish(decision.reason === "max_turns" ? "max_turns" : "closed");
      return;
    }
    if (decision.nextSpeaker === USER) {
      this.currentStatus = "awaiting_user";
      return;
    }
    const persona = scenario.cast.find((p) => p.id === decision.nextSpeaker);
    if (persona) await this.speak(persona, decision);
  }

  private async speak(persona: PersonaDefinition, decision: DirectorDecision): Promise<void> {
    const { clock } = this.deps;
    const turnId = this.deps.newId();
    const startedAt = clock.now();

    this.floor.take(persona.id);
    let result: GenerationResult;
    try {
      this.emit({
        type: "turn.started",
        turnId,
        speaker: persona.id,
        addressing: decision.addressing,
        intent: decision.intent,
      });
      result = await this.generate(persona, decision, turnId);
    } finally {
      this.floor.release(persona.id);
    }

    const { text, metrics, error } = result;
    this.turns.push({
      id: turnId,
      speaker: persona.id,
      addressing: decision.addressing,
      intent: decision.intent,
      text,
      startedAt,
      endedAt: clock.now(),
      error,
      metrics,
    });
    this.emit({ type: "turn.ended", turnId, metrics, error });
  }

  private async finish(reason: EndReason): Promise<void> {
    if (this.currentStatus === "closing" || this.currentStatus === "ended") return;
    this.currentStatus = "closing";
    try {
      await this.writeReport();
    } finally {
      this.currentStatus = "ended";
      this.emit({ type: "session.ended", reason });
    }
  }

  private async writeReport(): Promise<void> {
    const { scenario, language, llm, reporter } = this.deps;
    if (!reporter) return;
    const result = await this.pump(
      () =>
        llm.streamText({
          model: reporter,
          messages: composeReportPrompt({ scenario, language, transcript: this.turns }),
        }),
      (text) => this.emit({ type: "report.delta", text }),
    );
    this.reportText = result.text;
    this.emit({ type: "report.ended", error: result.error });
  }

  private generate(
    persona: PersonaDefinition,
    decision: DirectorDecision,
    turnId: string,
  ): Promise<GenerationResult> {
    const { scenario, language, llm } = this.deps;
    return this.pump(
      () =>
        llm.streamText({
          model: persona.model,
          messages: composePrompt({
            scenario,
            persona,
            language,
            decision,
            transcript: this.turns,
          }),
        }),
      (text) => this.emit({ type: "turn.delta", turnId, text }),
    );
  }

  /**
   * Consumes a model stream, forwarding each chunk. Model/gateway failures are captured as
   * `error`; failures inside `onDelta` (the publisher) propagate so they are never blamed on
   * the model.
   */
  private async pump(
    open: () => LlmStream,
    onDelta: (text: string) => void,
  ): Promise<GenerationResult> {
    let text = "";
    let iterator: AsyncIterator<string>;
    let metrics: Promise<CallMetrics | undefined>;
    try {
      const stream = open();
      metrics = stream.metrics.then(
        (m) => m,
        () => undefined,
      );
      iterator = stream.textStream[Symbol.asyncIterator]();
    } catch (err) {
      return { text, error: errorMessage(err) };
    }

    for (;;) {
      let next: IteratorResult<string>;
      try {
        next = await iterator.next();
      } catch (err) {
        return { text, error: errorMessage(err) };
      }
      if (next.done) break;
      text += next.value;
      onDelta(next.value);
    }
    return { text, metrics: await metrics };
  }

  private emit(event: SessionEventInput): void {
    this.seq += 1;
    this.deps.publisher.publish({ ...event, seq: this.seq });
  }
}
