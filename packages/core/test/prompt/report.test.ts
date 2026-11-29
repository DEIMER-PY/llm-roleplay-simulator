import type { ScenarioDefinition } from "@sim/contracts";
import { describe, expect, it } from "vitest";
import { composeReportPrompt, REPORT_COPY } from "../../src/prompt/report.ts";
import { persona, sampleScenario, turn } from "../fakes.ts";

const kinds: ScenarioDefinition["report"][] = [
  "evaluation",
  "debate_summary",
  "glossary",
  "benchmark",
];

describe("composeReportPrompt", () => {
  it.each(kinds)("asks for a %s report in the session language", (report) => {
    const scenario = sampleScenario({ report });
    const msgs = composeReportPrompt({
      scenario,
      language: "en",
      transcript: [turn("lead", undefined, "Hi"), turn("user", undefined, "Hello")],
    });
    const all = msgs.map((m) => m.content).join("\n");
    expect(all).toContain(REPORT_COPY.en.tasks[report]);
    expect(all).toContain("Respond exclusively in English.");
    expect(all).toContain("LEAD: Hi");
    expect(all).toContain("User: Hello");
  });

  it("includes the metrics table for benchmarks", () => {
    const scenario = sampleScenario({ report: "benchmark", cast: [persona("a"), persona("b")] });
    const all = composeReportPrompt({
      scenario,
      language: "es",
      transcript: [
        {
          ...turn("a"),
          metrics: { model: "nvidia/nemo", ttftMs: 120, durationMs: 900, outputTokens: 30 },
        },
      ],
    })
      .map((m) => m.content)
      .join("\n");
    expect(all).toContain("nvidia/nemo");
    expect(all).toContain("120");
  });
});
