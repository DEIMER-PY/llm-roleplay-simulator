import { describe, expect, it } from "vitest";
import { castVoices, speechOptionsFor } from "../src/voice/options.ts";

describe("speechOptionsFor", () => {
  it("uses the persona voice when it matches the session language", () => {
    expect(speechOptionsFor({ locale: "es-CO", pitch: 1.2, rate: 0.9 }, "es")).toEqual({
      language: "es-CO",
      pitch: 1.2,
      rate: 0.9,
    });
  });
  it("keeps pitch and rate but switches locale when languages differ", () => {
    expect(speechOptionsFor({ locale: "es-CO", pitch: 1.2, rate: 0.9 }, "en")).toEqual({
      language: "en-US",
      pitch: 1.2,
      rate: 0.9,
    });
  });
  it("falls back to defaults without a voice", () => {
    expect(speechOptionsFor(undefined, "es")).toEqual({ language: "es-ES", pitch: 1, rate: 1 });
  });
});

const SYSTEM = [
  { identifier: "es-helena", name: "Microsoft Helena - Spanish (Spain)", language: "es-ES" },
  { identifier: "es-pablo", name: "Microsoft Pablo - Spanish (Spain)", language: "es-ES" },
  { identifier: "mx-sabina", name: "Microsoft Sabina - Spanish (Mexico)", language: "es-MX" },
  { identifier: "mx-raul", name: "Microsoft Raul - Spanish (Mexico)", language: "es-MX" },
  { identifier: "en-zira", name: "Microsoft Zira - English (United States)", language: "en-US" },
];

describe("castVoices", () => {
  const person = (id: string, locale: string, gender: "female" | "male", pitch = 1) => ({
    id,
    voice: { locale, pitch, rate: 1, gender },
  });

  it("matches language, regional locale and gender", () => {
    const cast = castVoices(
      [person("nora", "es-MX", "female"), person("tomas", "es-ES", "male")],
      SYSTEM,
      "es",
    );
    expect(cast.get("nora")?.voice).toBe("mx-sabina");
    expect(cast.get("tomas")?.voice).toBe("es-pablo");
  });

  it("uses every installed voice before repeating one", () => {
    const cast = castVoices(
      [person("a", "es-ES", "male"), person("b", "es-ES", "male")],
      SYSTEM,
      "es",
    );
    expect(new Set([cast.get("a")?.voice, cast.get("b")?.voice])).toEqual(
      new Set(["es-pablo", "mx-raul"]),
    );
  });

  it("pulls apart the pitch of people forced to share a voice, deeper stays deeper", () => {
    const only = SYSTEM.filter((v) => v.identifier !== "mx-raul");
    const cast = castVoices(
      [person("deep", "es-ES", "male", 0.9), person("high", "es-ES", "male", 1)],
      only,
      "es",
    );
    expect(cast.get("deep")?.voice).toBe(cast.get("high")?.voice);
    const deep = cast.get("deep")?.pitch ?? 0;
    const high = cast.get("high")?.pitch ?? 0;
    expect(high - deep).toBeGreaterThan(0.25);
  });

  it("leaves the voice to the platform when none of the language is installed", () => {
    const spanishOnly = SYSTEM.filter((v) => v.language.startsWith("es"));
    const cast = castVoices([person("x", "en-GB", "male")], spanishOnly, "en");
    expect(cast.get("x")).toEqual({ pitch: 1 });
  });
});

describe("mood prosody", () => {
  it("lifts an excited voice and lowers a worried one, within the platform range", () => {
    const base = { locale: "es-ES", pitch: 1, rate: 1 };
    const happy = speechOptionsFor(base, "es", "surprised");
    const worried = speechOptionsFor(base, "es", "concerned");
    expect(happy.pitch).toBeGreaterThan(1);
    expect(worried.pitch).toBeLessThan(1);
    expect(worried.rate).toBeLessThan(1);
    expect(speechOptionsFor({ ...base, pitch: 1.95 }, "es", "surprised").pitch).toBe(2);
  });
  it("speaks with the cast voice and pitch", () => {
    const o = speechOptionsFor({ locale: "es-MX", pitch: 1, rate: 1 }, "es", "neutral", {
      voice: "mx-sabina",
      pitch: 1.2,
    });
    expect(o).toEqual({ language: "es-MX", pitch: 1.2, rate: 1, voice: "mx-sabina" });
  });
});
