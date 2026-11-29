import { REPORT_COPY } from "@sim/core";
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

  it("opens the conversation when nobody has spoken yet", async () => {
    const stream = createMockLlm({ delayMs: 0 }).streamText({
      model,
      messages: [{ role: "system", content: "Responde exclusivamente en español." }],
    });
    expect((await drain(stream)).join("")).toMatch(/Empecemos/);
  });

  it("addresses the human participant directly instead of by label", async () => {
    const stream = createMockLlm({ delayMs: 0 }).streamText({
      model,
      messages: [
        { role: "system", content: "Responde exclusivamente en español." },
        { role: "user", content: "Usuario: Tengo experiencia" },
      ],
    });
    expect((await drain(stream)).join("")).not.toMatch(/Usuario/);
  });

  it("varies its lines across consecutive calls", async () => {
    const llm = createMockLlm({ delayMs: 0 });
    const call = () =>
      drain(
        llm.streamText({
          model,
          messages: [
            { role: "system", content: "Responde exclusivamente en español." },
            { role: "user", content: "Pablo: ¿Qué opinas?" },
          ],
        }),
      ).then((c) => c.join(""));
    expect(await call()).not.toBe(await call());
  });

  it("writes a Markdown report for report prompts", async () => {
    const stream = createMockLlm({ delayMs: 0 }).streamText({
      model,
      messages: [
        { role: "system", content: `${REPORT_COPY.en.system}\n\nRespond exclusively in English.` },
        {
          role: "user",
          content: "Judge: task\n\nTranscript:\nLEAD: Hi\nUser: Hello\nLEAD: Next\n\nModel: x",
        },
      ],
    });
    const text = (await drain(stream)).join("");
    expect(text).toMatch(/^## Report/);
    expect(text).toContain("**LEAD**: 2 turns");
    expect(text).toContain("**User**: 1 turns");
    expect(text).not.toMatch(/Judge|Model/);
  });
});
