import { COPY, MEMORY_COPY, REPORT_COPY } from "@sim/core";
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

describe("createMockLlm live features", () => {
  const persona = (system: string, user = "Pablo: ¿Qué opinas?") =>
    createMockLlm({ delayMs: 0 }).streamText({
      model,
      messages: [
        { role: "system", content: `${system}\n\nResponde exclusivamente en español.` },
        { role: "user", content: user },
      ],
    });

  it("starts persona replies with a valid mood tag", async () => {
    const text = (await drain(persona("Tu personaje: Lucía"))).join("");
    expect(text).toMatch(
      /^\[\[mood:(neutral|happy|amused|thinking|skeptical|surprised|concerned|annoyed)\]\] \S/,
    );
  });

  it("brings up today's topic the first time it speaks", async () => {
    const text = (await drain(persona("Tema de hoy: IA en salud"))).join("");
    expect(text).toContain("IA en salud");
  });

  it("never repeats a line already said in the conversation", async () => {
    const llm = createMockLlm({ delayMs: 0 });
    const history: { role: "user" | "assistant"; content: string }[] = [];
    for (let i = 0; i < 4; i++) {
      const text = (
        await drain(
          llm.streamText({
            model,
            messages: [{ role: "system", content: "Tema de hoy: Pagos" }, ...history],
          }),
        )
      )
        .join("")
        .replace(/^\[\[mood:\w+\]\] /, "");
      expect(history.map((h) => h.content.replace(/^\w+: /, ""))).not.toContain(text);
      history.push({ role: "user", content: `P${i}: ${text}` });
    }
    // only the first speaker opens the agenda
    expect(history.filter((h) => h.content.includes("Pagos"))).toHaveLength(1);
  });

  it("introduces itself with its model and reads that back as team memory", async () => {
    const intro = await drain(
      createMockLlm({ delayMs: 0 }).streamText({
        model,
        messages: [
          {
            role: "system",
            content: [
              "Tu personaje: Bruno",
              "Rol: Backend",
              "Funcionas con el modelo: llama-3.3-70b",
              COPY.es.intents.introduce,
            ].join("\n"),
          },
        ],
      }),
    );
    const said = intro.join("").replace(/^\[\[mood:\w+\]\] /, "");
    expect(said).toContain("Soy Bruno y funciono con llama-3.3-70b");

    const notes = await drain(
      createMockLlm({ delayMs: 0 }).streamText({
        model,
        messages: [
          { role: "system", content: MEMORY_COPY.es.system },
          { role: "user", content: `Reunión:\nBruno: ${said}` },
        ],
      }),
    );
    expect(JSON.parse(notes.join(""))).toEqual([
      { kind: "member", text: "Bruno funciona con llama-3.3-70b y se encarga de: Backend" },
    ]);
  });

  it("stops streaming once aborted", async () => {
    const controller = new AbortController();
    const stream = createMockLlm({ delayMs: 1 }).streamText({
      model,
      messages: [{ role: "system", content: "Responde exclusivamente en español." }],
      signal: controller.signal,
    });
    const chunks: string[] = [];
    for await (const chunk of stream.textStream) {
      chunks.push(chunk);
      if (chunks.length === 2) controller.abort();
    }
    expect(chunks).toHaveLength(2);
  });

  it("does not tag reports", async () => {
    const stream = createMockLlm({ delayMs: 0 }).streamText({
      model,
      messages: [
        {
          role: "system",
          content: `${REPORT_COPY.es.system}\n\nResponde exclusivamente en español.`,
        },
        { role: "user", content: "Tarea\n\nTranscripción:\nA: hola" },
      ],
    });
    expect((await drain(stream)).join("")).not.toContain("[[mood:");
  });
});
