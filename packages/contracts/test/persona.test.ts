import { describe, expect, it } from "vitest";
import { PersonaDefinitionSchema } from "../src/index.ts";
import { persona } from "./fixtures.ts";

describe("PersonaDefinitionSchema", () => {
  it("accepts a valid persona", () => {
    expect(PersonaDefinitionSchema.parse(persona("lead")).id).toBe("lead");
  });
  it("accepts an optional voice", () => {
    const p = persona("lead", { voice: { locale: "es-CO", pitch: 1.1, rate: 0.9 } });
    expect(PersonaDefinitionSchema.parse(p).voice?.locale).toBe("es-CO");
  });
  it("rejects a non-slug id", () => {
    expect(PersonaDefinitionSchema.safeParse(persona("Tech Lead")).success).toBe(false);
  });
  it("rejects assertiveness out of range", () => {
    const p = persona("lead", {
      traits: { tone: "x", verbosity: "brief", assertiveness: 6 as 5 },
    });
    expect(PersonaDefinitionSchema.safeParse(p).success).toBe(false);
  });
  it("rejects a non-hex color", () => {
    expect(PersonaDefinitionSchema.safeParse(persona("lead", { color: "red" })).success).toBe(
      false,
    );
  });
});
