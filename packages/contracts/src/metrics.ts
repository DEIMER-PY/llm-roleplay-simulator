import { type Turn, USER } from "./turn.ts";

export interface BenchmarkRow {
  speaker: string;
  model: string | undefined;
  turns: number;
  errors: number;
  avgTtftMs: number | undefined;
  avgDurationMs: number | undefined;
  outputTokens: number;
  tokensPerSecond: number | undefined;
}

/**
 * Per-persona performance derived from a transcript. Shared by the server (judge prompt)
 * and the client (live table), so both always show the same numbers.
 */
export function summarizeBenchmark(
  castOrder: readonly string[],
  transcript: readonly Pick<Turn, "speaker" | "metrics" | "error">[],
): BenchmarkRow[] {
  return castOrder.map((speaker) => {
    const turns = transcript.filter((t) => t.speaker === speaker && t.speaker !== USER);
    const measured = turns.flatMap((t) => (t.metrics ? [t.metrics] : []));
    const totalMs = measured.reduce((a, m) => a + m.durationMs, 0);
    const tokens = measured.reduce((a, m) => a + (m.outputTokens ?? 0), 0);
    const avg = (pick: (m: (typeof measured)[number]) => number) =>
      measured.length ? measured.reduce((a, m) => a + pick(m), 0) / measured.length : undefined;
    return {
      speaker,
      model: measured[0]?.model,
      turns: turns.length,
      errors: turns.filter((t) => t.error).length,
      avgTtftMs: avg((m) => m.ttftMs),
      avgDurationMs: avg((m) => m.durationMs),
      outputTokens: tokens,
      tokensPerSecond: totalMs > 0 && tokens > 0 ? tokens / (totalMs / 1000) : undefined,
    };
  });
}
