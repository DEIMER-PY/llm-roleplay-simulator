import { MOODS } from "@sim/contracts";
import { describe, expect, it } from "vitest";
import { expressionFor, fromVector, toVector } from "../src/avatar/expressions.ts";
import { avatarTraits, SKIN_TONES } from "../src/avatar/traits.ts";
import { inkOn, shade } from "../src/ui/color.ts";

describe("avatarTraits", () => {
  it("is stable for an id and differs between ids", () => {
    const a = avatarTraits({ id: "lucia", color: "#C2410C" });
    expect(avatarTraits({ id: "lucia", color: "#C2410C" })).toEqual(a);
    const others = ["tomas", "nora", "ivan", "bruno", "ada"].map((id) =>
      JSON.stringify(avatarTraits({ id, color: "#C2410C" })),
    );
    expect(new Set([JSON.stringify(a), ...others]).size).toBeGreaterThan(3);
  });

  it("keeps explicit fields and fills in the rest", () => {
    const t = avatarTraits({ id: "x", color: "#336699", avatar: { hair: "bun", skin: 4 } });
    expect(t).toMatchObject({ hair: "bun", skin: 4 });
    expect(t.skin).toBeLessThan(SKIN_TONES.length);
    expect(t.hairColor).toMatch(/^#[0-9a-f]{6}$/i);
    expect(t.shirt).toBe(shade("#336699", -0.28));
  });

  it("shades toward black and white", () => {
    expect(shade("#808080", -1)).toBe("#000000");
    expect(shade("#808080", 1)).toBe("#ffffff");
    expect(shade("#123456", 0)).toBe("#123456");
  });
});

describe("expressionFor", () => {
  it("maps every mood to values in range", () => {
    for (const mood of MOODS) {
      const { brow, eye, mouth } = expressionFor(mood);
      for (const v of [brow.tilt, brow.lift, mouth.curve])
        expect(Math.abs(v)).toBeLessThanOrEqual(1);
      for (const v of [eye.open, eye.squint, mouth.width, mouth.open]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });

  it("smiles when happy and frowns when annoyed", () => {
    expect(expressionFor("happy").mouth.curve).toBeGreaterThan(0);
    expect(expressionFor("annoyed").mouth.curve).toBeLessThan(0);
    expect(expressionFor("surprised").brow.lift).toBeGreaterThan(
      expressionFor("neutral").brow.lift,
    );
  });

  it("round-trips through the tween vector", () => {
    for (const mood of MOODS)
      expect(fromVector(toVector(expressionFor(mood)))).toEqual(expressionFor(mood));
  });
});

describe("inkOn", () => {
  it("picks black text on light colours and white on dark ones", () => {
    expect(inkOn("#FAFAFA")).toBe("#09090B");
    expect(inkOn("#FDE047")).toBe("#09090B");
    expect(inkOn("#09090B")).toBe("#FFFFFF");
    expect(inkOn("#2563EB")).toBe("#FFFFFF");
  });
});
