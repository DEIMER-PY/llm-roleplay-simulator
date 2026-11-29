import type { CallMetrics, DirectorDecision, ModelRef, SessionEvent } from "@sim/contracts";
import type { DirectorContext } from "./director/context.ts";

export type { CallMetrics };

export interface DirectorPolicy {
  decide(ctx: DirectorContext): Promise<DirectorDecision>;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmStream {
  textStream: AsyncIterable<string>;
  metrics: Promise<CallMetrics>;
}

/** Single outbound port to any OpenAI-compatible gateway (OmniRoute in production). */
export interface LlmPort {
  streamText(req: {
    model: ModelRef;
    messages: ChatMessage[];
    signal?: AbortSignalLike;
    /** Hard cap on generated tokens (see OUTPUT_TOKENS). */
    maxOutputTokens?: number;
  }): LlmStream;
}

export interface EventPublisher {
  publish(event: SessionEvent): void;
}

export interface Clock {
  now(): number;
}

export type IdFactory = () => string;

/** Structural subset of the platform AbortSignal, so core stays free of DOM/Node typings. */
export interface AbortSignalLike {
  readonly aborted: boolean;
  addEventListener(type: "abort", listener: () => void): void;
}

export interface AbortControllerLike {
  readonly signal: AbortSignalLike;
  abort(): void;
}

/**
 * The platform AbortController (Node, browsers and React Native all have one), typed
 * structurally so core needs no DOM or Node typings. Its signal is a real AbortSignal,
 * which is what the gateway's fetch needs.
 */
export function newAbortController(): AbortControllerLike {
  const Ctor = (globalThis as { AbortController?: new () => AbortControllerLike }).AbortController;
  if (!Ctor) throw new Error("AbortController is not available on this platform");
  return new Ctor();
}
