import { describe, expect, it } from "vitest";
import { inkOn } from "../src/ui/color.ts";
import { ACCENTS, CUSTOM_THEME, customTheme, THEME_IDS, THEMES } from "../src/ui/themes.ts";

describe("themes", () => {
  it("keeps text readable on every custom accent, light and dark", () => {
    for (const hex of ACCENTS) {
      const def = customTheme(hex);
      for (const p of [def.light, def.dark]) expect(p.accentText).toBe(inkOn(p.accent));
    }
  });

  it("builds the custom theme from Graphite with the chosen accent", () => {
    const def = customTheme("#16A34A");
    expect(def.id).toBe(CUSTOM_THEME);
    expect(def.light.accent).toBe("#16A34A");
    expect(def.light.bg).toBe(THEMES[0]?.light.bg);
    expect(THEME_IDS).toContain(CUSTOM_THEME);
  });
});
