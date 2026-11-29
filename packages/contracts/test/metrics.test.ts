import { describe, expect, it } from "vitest";
import { summarizeBenchmark, type Turn } from "../src/index.ts";

const t = (speaker: string, metrics?: Turn["metrics"], error?: string): Turn => ({
  id: Math.random().toString(),
  speaker,
  intent: "ask",
  text: "x",
  startedAt: 0,
  endedAt: 1,
  metrics,
  error,
});

describe("summarizeBenchmark", () => {
  it("aggregates per persona, in cast order, ignoring the user", () => {
    const rows = summarizeBenchmark(
      ["a", "b"],
      [
        t("a", { model: "m-a", ttftMs: 100, durationMs: 1000, outputTokens: 50 }),
        t("user"),
        t("a", { model: "m-a", ttftMs: 300, durationMs: 3000, outputTokens: 150 }),
        t("b", undefined, "503"),
      ],
    );
    expect(rows).toEqual([
      {
        speaker: "a",
        model: "m-a",
        turns: 2,
        errors: 0,
        avgTtftMs: 200,
        avgDurationMs: 2000,
        outputTokens: 200,
        tokensPerSecond: 50,
      },
      {
        speaker: "b",
        model: undefined,
        turns: 1,
        errors: 1,
        avgTtftMs: undefined,
        avgDurationMs: undefined,
        outputTokens: 0,
        tokensPerSecond: undefined,
      },
    ]);
  });
});
