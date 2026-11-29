import { describe, expect, it } from "vitest";
import { createMockLlm } from "../src/mock.ts";
import { drain } from "./helpers.ts";

const model = { kind: "model" as const, id: "mock" };
const ask = (system: string) =>
  createMockLlm({ delayMs: 0 }).streamText({
    model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: "Pablo: ¿Qué opinas?" },
    ],
  });

describe("createMockLlm", () => {
  it("answers in Spanish when asked to", async () => {
    const stream = ask("Tu personaje: Lucía\n\nResponde exclusivamente en español.");
    const chunks = await drain(stream);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join("")).toMatch(/Pablo/);
    expect(await stream.metrics).toMatchObject({ model: "mock" });
  });

  it("answers in English when asked to", async () => {
    const text = (await drain(ask("Your character: Lucy\n\nRespond exclusively in English."))).join(
      "",
    );
    expect(text).toMatch(/[A-Za-z]/);
    expect(text).not.toMatch(/ñ|¿/);
  });
});
