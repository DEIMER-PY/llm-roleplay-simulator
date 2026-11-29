import { describe, expect, it } from "vitest";
import { MoodParser } from "../src/index.ts";

/** Feeds chunks and returns the visible text plus the detected mood. */
function run(chunks: string[]) {
  const p = new MoodParser();
  let text = "";
  let mood: string | undefined;
  for (const c of chunks) {
    const out = p.push(c);
    text += out.text;
    mood ??= out.mood;
  }
  text += p.flush();
  return { text, mood };
}

describe("MoodParser", () => {
  it("strips a tag in the first chunk", () => {
    expect(run(["[[mood:happy]] Hola a todos"])).toEqual({ text: "Hola a todos", mood: "happy" });
  });

  it("handles a tag split across chunks", () => {
    expect(run(["[[mo", "od:skep", "tical]]", " Bueno,", " no sé."])).toEqual({
      text: "Bueno, no sé.",
      mood: "skeptical",
    });
  });

  it("tolerates leading whitespace before the tag", () => {
    expect(run(["  \n[[mood:surprised]]¡Vaya!"])).toEqual({ text: "¡Vaya!", mood: "surprised" });
  });

  it("maps an unknown mood to neutral and still strips the tag", () => {
    expect(run(["[[mood:furious]] Basta."])).toEqual({ text: "Basta.", mood: "neutral" });
  });

  it("passes text through untouched when there is no tag", () => {
    const long = "Esto es una respuesta sin etiqueta que supera los cuarenta caracteres.";
    expect(run([long.slice(0, 10), long.slice(10)])).toEqual({ text: long, mood: undefined });
  });

  it("flushes a short reply without a tag", () => {
    expect(run(["Sí."])).toEqual({ text: "Sí.", mood: undefined });
  });

  it("emits text as soon as it knows there is no tag", () => {
    const p = new MoodParser();
    expect(p.push("Hola").text).toBe("Hola");
  });
});
