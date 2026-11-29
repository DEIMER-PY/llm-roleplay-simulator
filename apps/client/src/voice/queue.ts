import type { Speaker } from "@sim/contracts";
import type { SpeechOptions } from "./options.ts";

export interface Utterance {
  turnId: string;
  speaker: Speaker;
  text: string;
  options: SpeechOptions;
}

/** The platform's text-to-speech: speaks one utterance and calls `done` exactly once. */
export interface SpeechEngine {
  speak(text: string, options: SpeechOptions, done: () => void): void;
  stop(): void;
  /** Optional head start: called as soon as an utterance is queued (e.g. to fetch audio). */
  prepare?(text: string, options: SpeechOptions): void;
}

/**
 * Plays utterances one at a time, so sentences can be queued while a turn still streams.
 * When a turn's last sentence has been queued (`finish`), its callback runs right after
 * that sentence is heard, which is how the client tells the server "I'm done reading".
 */
export class SpeechQueue {
  private items: Utterance[] = [];
  private playing: Utterance | null = null;
  private finished = new Map<string, () => void>();
  private listeners = new Set<() => void>();

  constructor(private readonly engine: SpeechEngine) {}

  /** What is being read aloud right now. */
  get current(): Utterance | null {
    return this.playing;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  push(utterance: Utterance): void {
    this.items.push(utterance);
    this.engine.prepare?.(utterance.text, utterance.options);
    this.pump();
  }

  /** No more sentences will come for `turnId`; `onSpoken` runs once all of them are heard. */
  finish(turnId: string, onSpoken: () => void): void {
    if (this.pending(turnId)) this.finished.set(turnId, onSpoken);
    else onSpoken();
  }

  /** Silences everything (the user cut in, muted the call or left). */
  clear(): void {
    this.items = [];
    this.finished.clear();
    const was = this.playing;
    this.playing = null;
    if (was) this.engine.stop();
    this.emit();
  }

  private pending(turnId: string): boolean {
    return this.playing?.turnId === turnId || this.items.some((u) => u.turnId === turnId);
  }

  private pump(): void {
    if (this.playing) return;
    const next = this.items.shift() ?? null;
    this.playing = next;
    this.emit();
    if (next) this.engine.speak(next.text, next.options, () => this.done(next));
  }

  private done(u: Utterance): void {
    if (this.playing !== u) return; // stopped by clear()
    this.playing = null;
    const onSpoken = this.pending(u.turnId) ? undefined : this.finished.get(u.turnId);
    if (onSpoken) {
      this.finished.delete(u.turnId);
      onSpoken();
    }
    this.pump();
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }
}
