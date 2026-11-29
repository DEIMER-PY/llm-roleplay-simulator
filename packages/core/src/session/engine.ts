import {
  type CallMetrics,
  type DirectorDecision,
  type Language,
  type ModelRef,
  type Mood,
  type PersonaDefinition,
  type Reaction,
  type ScenarioDefinition,
  type SessionEventInput,
  type Speaker,
  type Turn,
  USER,
} from "@sim/contracts";
import type { DirectorOutcome, ResilientDirector } from "../director/resilient.ts";
import { NotUsersTurnError } from "../errors.ts";
import { longDate, OUTPUT_TOKENS, turnBudget } from "../llm/budgets.ts";
import {
  type AbortControllerLike,
  type AbortSignalLike,
  type Clock,
  type EventPublisher,
  type IdFactory,
  type LlmPort,
  type LlmStream,
  newAbortController,
} from "../ports.ts";
import { composePrompt } from "../prompt/composer.ts";
import { MoodParser } from "../prompt/mood.ts";
import { composeReportPrompt } from "../prompt/report.ts";
import { Floor } from "./floor.ts";
import { isIntroRequest } from "./intro.ts";

export type SessionStatus = "running" | "awaiting_user" | "closing" | "ended";
type EndReason = "max_turns" | "closed";

interface GenerationResult {
  text: string;
  metrics?: CallMetrics;
  error?: string;
  mood?: Mood;
}

/** Turns raw model chunks into visible text (e.g. strips the mood tag). */
interface ChunkSink {
  push(raw: string): string;
  flush(): string;
}

const passThrough: ChunkSink = { push: (raw) => raw, flush: () => "" };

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
  /** Notes the team kept from previous meetings of this scenario. */
  memory?: readonly string[];
  /** The concrete model behind a scenario model ref (e.g. after provider aliases). */
  modelLabel?: (model: ModelRef) => string;
}

/** A sequence of turns the director does not interfere with. */
export type Round = "intro";

/**
 * Runs one session: asks the director who speaks next, gives that persona the floor,
 * streams its reply as events, and stops whenever the user is due or the session ends.
 * The user can set the agenda, react, and interrupt whoever is speaking.
 */
export class SessionEngine {
  private readonly turns: Turn[] = [];
  private readonly floor = new Floor();
  private currentStatus: SessionStatus = "running";
  private handRaised = false;
  private seq = 0;
  private queue: Promise<void> = Promise.resolve();
  private reportText = "";
  private topicText: string | undefined;
  /** Set by a topic change: the host (first of the cast) opens the new topic next. */
  private topicPending = false;
  /** What the user said while someone else held the floor; recorded at the next boundary. */
  private pendingUser: string | null = null;
  private reaction: Reaction | undefined;
  private inflight: AbortControllerLike | null = null;
  /** Personas still due in the current round (e.g. introductions), in order. */
  private round: string[] = [];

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

  /** Today's agenda, when the user set one. */
  get topic(): string | undefined {
    return this.topicText;
  }

  /** Sets or changes the agenda. The host opens it on the next turn; nobody is cut off. */
  setTopic(topic: string): void {
    if (this.currentStatus === "closing" || this.currentStatus === "ended") return;
    this.topicText = topic;
    this.topicPending = true;
    if (this.currentStatus === "awaiting_user") this.currentStatus = "running";
    this.emit({ type: "topic.changed", topic });
  }

  /**
   * Cuts the persona currently speaking (participants only). The partial turn is kept and
   * marked as interrupted. Returns false when nobody is speaking.
   */
  interrupt(): boolean {
    if (!this.inflight || this.deps.scenario.userRole !== "participant") return false;
    this.inflight.abort();
    return true;
  }

  /**
   * Gives every persona the floor in turn, without the director: "intro" has each one
   * say their name, model, strengths and preferred role. Ignored once the call closes.
   */
  startRound(_round: Round): void {
    if (this.currentStatus === "closing" || this.currentStatus === "ended") return;
    this.round = this.deps.scenario.cast.map((p) => p.id);
    if (this.currentStatus === "awaiting_user") this.currentStatus = "running";
  }

  /** A quick reaction from the user; the next speaker gets to see it. */
  react(reaction: Reaction): void {
    if (this.currentStatus === "ended") return;
    this.reaction = reaction;
    this.emit({ type: "user.reacted", reaction });
  }

  /** Returns false (and emits nothing) when the user cannot take the floor right now. */
  raiseHand(): boolean {
    if (this.deps.scenario.userRole === "observer" || this.currentStatus !== "running") {
      return false;
    }
    if (this.handRaised) return true;
    this.handRaised = true;
    this.emit({ type: "hand.raised" });
    return true;
  }

  /**
   * The user speaks. With the floor, the turn is recorded now. While a persona speaks, a
   * participant interrupts it and the audience raises a hand; either way the words are
   * kept and recorded at the next turn boundary (returns null then).
   */
  submitUserTurn(text: string): Turn | null {
    const status = this.currentStatus;
    const role = this.deps.scenario.userRole;
    if (role === "observer" || status === "closing" || status === "ended") {
      throw new NotUsersTurnError(status);
    }
    if (status === "awaiting_user") return this.recordUser(text);
    this.pendingUser = text;
    if (role === "audience") this.raiseHand();
    else this.interrupt();
    return null;
  }

  /** Runs one director decision + turn. Concurrent calls are queued, never interleaved. */
  step(): Promise<void> {
    return this.enqueue(() => this.runStep());
  }

  /** Ends the session on the user's request, after any in-flight turn. Idempotent. */
  end(): Promise<void> {
    return this.enqueue(() => this.finish("closed"));
  }

  async runUntilUser(): Promise<void> {
    while (this.currentStatus === "running") await this.step();
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const run = this.queue.then(task);
    this.queue = run.catch(() => {}); // a failed task must not block the following ones
    return run;
  }

  private recordUser(text: string): Turn {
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
    if (isIntroRequest(text)) this.startRound("intro");
    return turn;
  }

  private takePendingUser(): string {
    const text = this.pendingUser ?? "";
    this.pendingUser = null;
    return text;
  }

  private async runStep(): Promise<void> {
    if (this.currentStatus !== "running") return;
    const { scenario } = this.deps;
    if (this.pendingUser !== null && scenario.userRole === "participant") {
      this.recordUser(this.takePendingUser());
    }
    const { decision, source } = await this.nextDecision();
    this.emit({ type: "director.decided", decision, source });

    if (decision.intent === "close") {
      await this.finish(decision.reason === "max_turns" ? "max_turns" : "closed");
      return;
    }
    if (decision.nextSpeaker === USER) {
      if (this.pendingUser !== null) this.recordUser(this.takePendingUser());
      else this.currentStatus = "awaiting_user";
      return;
    }
    const persona = scenario.cast.find((p) => p.id === decision.nextSpeaker);
    if (persona) await this.speak(persona, decision);
  }

  private nextDecision(): Promise<DirectorOutcome> {
    const { scenario, language } = this.deps;
    const host = scenario.cast[0];
    const next = this.round.shift();
    if (next) {
      return Promise.resolve({
        decision: { nextSpeaker: next, intent: "introduce", reason: "introductions" },
        source: "heuristic",
      });
    }
    if (this.topicPending && host) {
      this.topicPending = false;
      return Promise.resolve({
        decision: { nextSpeaker: host.id, intent: "follow_up", reason: "topic changed" },
        source: "heuristic",
      });
    }
    return this.deps.director.decide({
      scenario,
      language,
      transcript: this.turns,
      handRaised: this.handRaised,
      topic: this.topicText,
      memory: this.deps.memory,
    });
  }

  private async speak(persona: PersonaDefinition, decision: DirectorDecision): Promise<void> {
    const { clock } = this.deps;
    const turnId = this.deps.newId();
    const startedAt = clock.now();

    this.floor.take(persona.id);
    const abort = newAbortController();
    this.inflight = abort;
    let result: GenerationResult;
    try {
      this.emit({
        type: "turn.started",
        turnId,
        speaker: persona.id,
        addressing: decision.addressing,
        intent: decision.intent,
      });
      result = await this.generate(persona, decision, turnId, abort.signal);
    } finally {
      this.inflight = null;
      this.floor.release(persona.id);
    }

    const { text, metrics, error, mood } = result;
    const interrupted = abort.signal.aborted;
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
      mood,
      interrupted: interrupted || undefined,
    });
    if (interrupted) this.emit({ type: "turn.interrupted", turnId });
    this.emit({ type: "turn.ended", turnId, metrics, error });
    // Cut off before saying anything yet (voice barge-in): wait for the user's words.
    if (interrupted && this.pendingUser === null) this.currentStatus = "awaiting_user";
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

  private today(): string {
    return longDate(this.deps.clock.now(), this.deps.language);
  }

  private async writeReport(): Promise<void> {
    const { scenario, language, llm, reporter } = this.deps;
    if (!reporter) return;
    const result = await this.pump(
      () =>
        llm.streamText({
          model: reporter,
          messages: composeReportPrompt({
            scenario,
            language,
            transcript: this.turns,
            topic: this.topicText,
            today: this.today(),
          }),
          maxOutputTokens: OUTPUT_TOKENS.report,
        }),
      (text) => this.emit({ type: "report.delta", text }),
    );
    this.reportText = result.text;
    this.emit({ type: "report.ended", error: result.error });
  }

  private async generate(
    persona: PersonaDefinition,
    decision: DirectorDecision,
    turnId: string,
    signal: AbortSignalLike,
  ): Promise<GenerationResult> {
    const { scenario, language, llm, modelLabel } = this.deps;
    const revealModel = decision.intent === "introduce" || scenario.kind === "benchmark";
    const messages = composePrompt({
      scenario,
      persona,
      language,
      decision,
      transcript: this.turns,
      topic: this.topicText,
      reaction: this.reaction,
      memory: this.deps.memory,
      modelLabel: revealModel ? modelLabel?.(persona.model) : undefined,
      today: this.today(),
    });
    this.reaction = undefined;
    const parser = new MoodParser();
    let mood: Mood | undefined;
    const sink: ChunkSink = {
      push: (raw) => {
        const out = parser.push(raw);
        if (out.mood && !mood) {
          mood = out.mood;
          this.emit({ type: "turn.mood", turnId, mood });
        }
        return out.text;
      },
      flush: () => parser.flush(),
    };
    const result = await this.pump(
      () =>
        llm.streamText({
          model: persona.model,
          messages,
          signal,
          maxOutputTokens: turnBudget(persona),
        }),
      (text) => this.emit({ type: "turn.delta", turnId, text }),
      sink,
      signal,
    );
    return { ...result, mood };
  }

  /**
   * Consumes a model stream, forwarding each visible chunk. Model/gateway failures are
   * captured as `error`; failures inside `onDelta` (the publisher) propagate so they are
   * never blamed on the model. An abort stops at once, keeping what was said so far.
   */
  private async pump(
    open: () => LlmStream,
    onDelta: (text: string) => void,
    sink: ChunkSink = passThrough,
    signal?: AbortSignalLike,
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

    const forward = (visible: string) => {
      if (!visible) return;
      text += visible;
      onDelta(visible);
    };
    // Resolves when the user interrupts, so a stream that ignores the signal cannot hang us.
    const aborted = signal
      ? new Promise<"aborted">((resolve) => {
          if (signal.aborted) resolve("aborted");
          else signal.addEventListener("abort", () => resolve("aborted"));
        })
      : undefined;

    for (;;) {
      let next: IteratorResult<string> | "aborted";
      try {
        const pending = iterator.next();
        pending.catch(() => {}); // may reject after an abort, when nobody awaits it
        next = aborted ? await Promise.race([pending, aborted]) : await pending;
      } catch (err) {
        return { text, error: errorMessage(err) };
      }
      if (next === "aborted") {
        void Promise.resolve()
          .then(() => iterator.return?.())
          .catch(() => {});
        forward(sink.flush());
        return { text };
      }
      if (next.done) break;
      forward(sink.push(next.value));
    }
    forward(sink.flush());
    return { text, metrics: await metrics };
  }

  private emit(event: SessionEventInput): void {
    this.seq += 1;
    this.deps.publisher.publish({ ...event, seq: this.seq });
  }
}
