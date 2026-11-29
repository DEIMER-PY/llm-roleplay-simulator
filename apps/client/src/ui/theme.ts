import { createContext, createElement, type ReactNode, useContext, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import { readPref, writePref } from "./prefs.ts";
import {
  ACCENTS,
  CUSTOM_THEME,
  customTheme,
  DEFAULT_ACCENT,
  DEFAULT_THEME,
  type Palette,
  SCHEMES,
  type Scheme,
  THEME_IDS,
  THEMES,
  type ThemeDef,
} from "./themes.ts";

/**
 * Two layers: the "studio" (the call, always dark and neutral like a video call, so faces
 * and the green speaking ring carry the colour) and the "desk" (lists, settings and the
 * thread), coloured by the theme the user picks in Settings (see themes.ts).
 */
export const studio = {
  ink: "#09090B",
  wall: "#121214",
  /** Table top: a warm walnut so the room reads as a room, not as another panel. */
  table: "#5A3D2B",
  tableTop: "#7A5338",
  tableEdge: "#3B271B",
  tableText: "#F6E7D6",
  chair: "#26262B",
  chairArm: "#303036",
  /** Notepads and cups on the table. */
  paper: "#EFE8DC",
  coffee: "#4A2E1C",
  /** Video tiles (gallery and speaker views). */
  tile: "#1B1B1F",
  onAir: "#3BD68A",
  onAirSoft: "rgba(59, 214, 138, 0.22)",
  seatText: "#FAFAFA",
  seatMuted: "#A1A1AA",
  plate: "rgba(9, 9, 11, 0.82)",
  control: "#222226",
  controlOn: "#303036",
  hangUp: "#EF4444",
} as const;

/** Signal colour per scenario kind: sidebar tiles, chips and the lobby header. */
export const kindColor = {
  meeting: "#A78BFA",
  panel: "#60A5FA",
  debate: "#FB7185",
  immersion: "#FBBF24",
  benchmark: "#34D399",
} as const;

export type Theme = Palette;

interface Appearance {
  theme: Theme;
  themeId: string;
  scheme: Scheme;
  /** The scheme actually shown (system resolved). */
  resolved: "light" | "dark";
  /** Accent of the custom theme (kept even while another theme is chosen). */
  accent: string;
  setThemeId: (id: string) => void;
  setScheme: (scheme: Scheme) => void;
  setAccent: (hex: string) => void;
}

const THEME_KEY = "sim.theme";
const SCHEME_KEY = "sim.scheme";
const ACCENT_KEY = "sim.accent";

const AppearanceContext = createContext<Appearance | null>(null);

/** Holds the chosen theme and scheme (remembered on this device) for the whole app. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [themeId, setId] = useState(() => readPref(THEME_KEY, THEME_IDS, DEFAULT_THEME));
  const [scheme, setSch] = useState<Scheme>(() => readPref(SCHEME_KEY, SCHEMES, "system"));
  const [accent, setAcc] = useState<string>(() => readPref(ACCENT_KEY, ACCENTS, DEFAULT_ACCENT));
  const value = useMemo<Appearance>(() => {
    const def =
      themeId === CUSTOM_THEME
        ? customTheme(accent)
        : (THEMES.find((x) => x.id === themeId) ?? (THEMES[0] as ThemeDef));
    const resolved = scheme === "system" ? (system === "light" ? "light" : "dark") : scheme;
    return {
      theme: def[resolved],
      themeId,
      scheme,
      resolved,
      accent,
      setAccent: (hex) => {
        setAcc(hex);
        writePref(ACCENT_KEY, hex);
        setId(CUSTOM_THEME);
        writePref(THEME_KEY, CUSTOM_THEME);
      },
      setThemeId: (id) => {
        setId(id);
        writePref(THEME_KEY, id);
      },
      setScheme: (next) => {
        setSch(next);
        writePref(SCHEME_KEY, next);
      },
    };
  }, [themeId, scheme, system, accent]);
  return createElement(AppearanceContext.Provider, { value }, children);
}

export function useAppearance(): Appearance {
  const a = useContext(AppearanceContext);
  if (!a) throw new Error("useAppearance needs <ThemeProvider>");
  return a;
}

export function useTheme(): Theme {
  return useAppearance().theme;
}

/** Font faces are separate families (one per weight) so Android never fakes bold. */
export const font = {
  display: "BricolageGrotesque_700Bold",
  displaySemi: "BricolageGrotesque_600SemiBold",
  body: "AtkinsonHyperlegible_400Regular",
  bodyBold: "AtkinsonHyperlegible_700Bold",
} as const;

/** Modular scale (≈1.25) anchored at a 16px body. */
export const type = { xs: 12, sm: 14, md: 16, lg: 20, xl: 25, xxl: 31 } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 36 } as const;

/** Radius follows hierarchy: small controls, medium panels, large stage surfaces. */
export const radius = { sm: 6, md: 12, lg: 20, pill: 999 } as const;

export const elevation = {
  low: { boxShadow: "0 1px 2px rgba(11, 13, 23, 0.14)" },
  high: { boxShadow: "0 14px 36px rgba(11, 13, 23, 0.32)" },
} as const;
