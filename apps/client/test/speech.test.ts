import { describe, expect, it, vi } from "vitest";
import { isEcho, words } from "../src/voice/echo.ts";
import { type SpeechEngine, SpeechQueue, type Utterance } from "../src/voice/queue.ts";
import { packSentences, splitSentences } from "../src/voice/sentences.ts";

describe("splitSentences", () => {
  it("keeps the unfinished tail for later", () => {
    expect(splitSentences("Hola. ¿Qué tal? Bien")).toEqual({
      done: ["Hola.", "¿Qué tal?"],
      rest: "Bien",
    });
  });

  it("waits for whitespace before closing a sentence", () => {
    expect(splitSentences("Cuesta 3.5 millones.")).toEqual({
      done: [],
      rest: "Cuesta 3.5 millones.",
    });
    expect(splitSentences("«¡Vamos!» dijo. Y")).toEqual({
      done: ["«¡Vamos!»", "dijo."],
      rest: "Y",
    });
  });
});

describe("isEcho", () => {
  it("recognizes the persona's own words coming back through the mic", () => {
    expect(
      isEcho("yo empezaría por los riesgos", "Yo empezaría por los riesgos. ¿Qué opinan?"),
    ).toBe(true);
  });

  it("lets the user's own words through", () => {
    expect(isEcho("espera tengo una duda", "Yo empezaría por los riesgos.")).toBe(false);
    expect(isEcho("hola a todos", "")).toBe(false);
  });

  it("ignores accents and punctuation", () => {
    expect(words("¡Qué Opinión!")).toEqual(["que", "opinion"]);
  });
});

describe("SpeechQueue", () => {
  const utter = (turnId: string, text: string): Utterance => ({
    turnId,
    speaker: "a",
    text,
    options: { language: "es-ES", pitch: 1, rate: 1 },
  });

  function fakeEngine() {
    const spoken: string[] = [];
    let done: (() => void) | null = null;
    const engine: SpeechEngine = {
      speak: (text, _o, cb) => {
        spoken.push(text);
        done = cb;
      },
      stop: vi.fn(() => {
        done = null;
      }),
    };
    return { engine, spoken, end: () => done?.() };
  }

  it("plays one sentence at a time and acks the turn after its last one", () => {
    const f = fakeEngine();
    const q = new SpeechQueue(f.engine);
    const ack = vi.fn();
    q.push(utter("t1", "Uno."));
    q.push(utter("t1", "Dos."));
    expect(f.spoken).toEqual(["Uno."]);
    q.finish("t1", ack);
    f.end();
    expect(f.spoken).toEqual(["Uno.", "Dos."]);
    expect(ack).not.toHaveBeenCalled();
    f.end();
    expect(ack).toHaveBeenCalledOnce();
    expect(q.current).toBeNull();
  });

  it("acks at once when the turn has nothing left to read", () => {
    const q = new SpeechQueue(fakeEngine().engine);
    const ack = vi.fn();
    q.finish("t9", ack);
    expect(ack).toHaveBeenCalledOnce();
  });

  it("clear silences everything without acking", () => {
    const f = fakeEngine();
    const q = new SpeechQueue(f.engine);
    const ack = vi.fn();
    const changes = vi.fn();
    q.subscribe(changes);
    q.push(utter("t1", "Uno."));
    q.push(utter("t1", "Dos."));
    q.finish("t1", ack);
    q.clear();
    expect(f.engine.stop).toHaveBeenCalled();
    expect(q.current).toBeNull();
    expect(ack).not.toHaveBeenCalled();
    expect(changes).toHaveBeenCalled();
  });
});

describe("packSentences", () => {
  it("keeps a turn in one piece when it fits", () => {
    expect(packSentences("Hola. ¿Qué tal? Bien.", 100)).toEqual(["Hola. ¿Qué tal? Bien."]);
  });
  it("cuts between sentences, and inside one only when it alone is too long", () => {
    expect(packSentences("Uno dos. Tres cuatro.", 12)).toEqual(["Uno dos.", "Tres cuatro."]);
    expect(packSentences("palabra palabra palabra", 16)).toEqual(["palabra palabra", "palabra"]);
    expect(packSentences("   ", 10)).toEqual([]);
  });
});
