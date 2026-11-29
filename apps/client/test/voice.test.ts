import { describe, expect, it } from "vitest";
import { speechOptionsFor } from "../src/voice/options.ts";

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
