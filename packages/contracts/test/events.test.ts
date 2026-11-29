import { describe, expect, it } from "vitest";
import { SessionEventSchema } from "../src/index.ts";

describe("SessionEventSchema", () => {
  it("parses a turn.delta", () => {
    const e = SessionEventSchema.parse({ type: "turn.delta", seq: 3, turnId: "t1", text: "Ho" });
    expect(e.type).toBe("turn.delta");
  });
  it("rejects turn.delta without turnId", () => {
    expect(SessionEventSchema.safeParse({ type: "turn.delta", seq: 1, text: "x" }).success).toBe(
      false,
    );
  });
  it("rejects an unknown type", () => {
    expect(SessionEventSchema.safeParse({ type: "nope", seq: 1 }).success).toBe(false);
  });
});

describe("report events", () => {
  it("parses report.delta and report.ended", () => {
    expect(SessionEventSchema.parse({ type: "report.delta", seq: 9, text: "## " }).type).toBe(
      "report.delta",
    );
    expect(SessionEventSchema.parse({ type: "report.ended", seq: 10 }).type).toBe("report.ended");
  });
});
