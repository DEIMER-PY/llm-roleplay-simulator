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
