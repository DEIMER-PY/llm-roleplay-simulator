import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { CallMetrics, ModelRef } from "@sim/contracts";
import type { ChatMessage, LlmPort, LlmStream } from "@sim/core";
import { type ModelMessage, streamText } from "ai";

export interface GatewayOptions {
  baseURL: string;
  apiKey: string;
  /** Injected for tests; defaults to global fetch. */
  fetch?: typeof globalThis.fetch;
  maxRetries?: number;
  now?: () => number;
}

/**
 * The single production LlmPort: any OpenAI-compatible endpoint (OmniRoute).
 * Model/combo choice, fallbacks and quotas live in the gateway, not here.
 */
export function createGatewayLlm(opts: GatewayOptions): LlmPort {
  const provider = createOpenAICompatible({
    name: "gateway",
    baseURL: opts.baseURL,
    apiKey: opts.apiKey,
    fetch: opts.fetch,
    includeUsage: true,
  });
  const now = opts.now ?? (() => performance.now());

  return {
    streamText({ model, messages, signal, maxOutputTokens }): LlmStream {
      const started = now();
      let firstChunkAt: number | undefined;
      let resolveMetrics: (m: CallMetrics) => void = () => {};
      let rejectMetrics: (e: unknown) => void = () => {};
      const metrics = new Promise<CallMetrics>((res, rej) => {
        resolveMetrics = res;
        rejectMetrics = rej;
      });
      metrics.catch(() => {}); // consumers may ignore metrics on failure

      const result = streamText({
        model: provider.chatModel(model.id),
        system: systemOf(messages),
        messages: conversationOf(messages),
        maxOutputTokens,
        maxRetries: opts.maxRetries ?? 1,
        abortSignal: signal as AbortSignal | undefined,
        onError: () => {}, // errors are surfaced through textStream instead of logged
      });

      async function* text(): AsyncGenerator<string> {
        try {
          for await (const part of result.fullStream) {
            if (part.type === "text-delta") {
              firstChunkAt ??= now();
              yield part.text;
            } else if (part.type === "error") {
              throw part.error instanceof Error ? part.error : new Error(String(part.error));
            }
          }
          const usage = await result.totalUsage;
          resolveMetrics(toMetrics(model, started, firstChunkAt, now(), usage.outputTokens));
        } catch (err) {
          rejectMetrics(err);
          throw err;
        }
      }
      return { textStream: text(), metrics };
    },
  };
}

function systemOf(messages: ChatMessage[]): string | undefined {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content);
  return system.length ? system.join("\n\n") : undefined;
}

function conversationOf(messages: ChatMessage[]): ModelMessage[] {
  return messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
}

function toMetrics(
  model: ModelRef,
  started: number,
  firstChunkAt: number | undefined,
  ended: number,
  outputTokens: number | undefined,
): CallMetrics {
  return {
    model: model.id,
    ttftMs: Math.max(0, (firstChunkAt ?? ended) - started),
    durationMs: Math.max(0, ended - started),
    ...(outputTokens !== undefined ? { outputTokens } : {}),
  };
}
