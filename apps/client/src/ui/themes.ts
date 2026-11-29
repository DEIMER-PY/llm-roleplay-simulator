import { inkOn, shade } from "./color.ts";

/**
 * Colour themes for the "desk" (lists, settings, thread). Each has a light and a dark
 * variant; the user picks a theme and a scheme (system, light or dark) in Settings. The
 * rail stays dark in every theme, like a chat app's sidebar, and the call stays dark too.
 */
export interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  rail: string;
  railPanel: string;
  railText: string;
  railActive: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  accentText: string;
  danger: string;
}

export interface ThemeDef {
  id: string;
  name: string;
  light: Palette;
  dark: Palette;
}

type Rail = Pick<Palette, "rail" | "railPanel" | "railText" | "railActive">;

function theme(
  id: string,
  name: string,
  rail: Rail,
  light: Omit<Palette, keyof Rail>,
  dark: Omit<Palette, keyof Rail>,
): ThemeDef {
  return { id, name, light: { ...rail, ...light }, dark: { ...rail, ...dark } };
}

export const THEMES: readonly ThemeDef[] = [
  theme(
    "graphite",
    "Grafito",
    { rail: "#0A0A0B", railPanel: "#111113", railText: "#A1A1AA", railActive: "#27272A" },
    {
      bg: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#F4F4F5",
      text: "#09090B",
      muted: "#71717A",
      border: "#E4E4E7",
      accent: "#09090B",
      accentText: "#FFFFFF",
      danger: "#DC2626",
    },
    {
      bg: "#111113",
      surface: "#18181B",
      surfaceAlt: "#232327",
      text: "#FAFAFA",
      muted: "#A1A1AA",
      border: "#2A2A2F",
      accent: "#FAFAFA",
      accentText: "#09090B",
      danger: "#F87171",
    },
  ),
  theme(
    "midnight",
    "Medianoche",
    { rail: "#0D1020", railPanel: "#13172B", railText: "#AEB5D6", railActive: "#252B4D" },
    {
      bg: "#F3F4FA",
      surface: "#FFFFFF",
      surfaceAlt: "#ECEEF8",
      text: "#151829",
      muted: "#5D6386",
      border: "#DDE0EF",
      accent: "#6A5AF9",
      accentText: "#FFFFFF",
      danger: "#E0384B",
    },
    {
      bg: "#171A2C",
      surface: "#1E2238",
      surfaceAlt: "#272C47",
      text: "#ECEEFA",
      muted: "#9BA2C4",
      border: "#2F3557",
      accent: "#8B7CFF",
      accentText: "#100B33",
      danger: "#FF6474",
    },
  ),
  theme(
    "ocean",
    "Océano",
    { rail: "#07131B", railPanel: "#0C1A24", railText: "#9DB8C8", railActive: "#173041" },
    {
      bg: "#F3F8FB",
      surface: "#FFFFFF",
      surfaceAlt: "#E5F0F6",
      text: "#0B1B25",
      muted: "#527082",
      border: "#D2E3EC",
      accent: "#0284C7",
      accentText: "#FFFFFF",
      danger: "#DC2626",
    },
    {
      bg: "#0E1A22",
      surface: "#13232E",
      surfaceAlt: "#1B3140",
      text: "#EAF4F8",
      muted: "#8FA9B8",
      border: "#23404F",
      accent: "#38BDF8",
      accentText: "#04202E",
      danger: "#F87171",
    },
  ),
  theme(
    "forest",
    "Bosque",
    { rail: "#08140F", railPanel: "#0D1C15", railText: "#9DBFAE", railActive: "#183326" },
    {
      bg: "#F4F9F6",
      surface: "#FFFFFF",
      surfaceAlt: "#E6F2EB",
      text: "#0C1F16",
      muted: "#557566",
      border: "#D3E6DB",
      accent: "#059669",
      accentText: "#FFFFFF",
      danger: "#DC2626",
    },
    {
      bg: "#0F1A15",
      surface: "#14241C",
      surfaceAlt: "#1C3227",
      text: "#EAF6EF",
      muted: "#8EAF9E",
      border: "#244034",
      accent: "#34D399",
      accentText: "#03251A",
      danger: "#F87171",
    },
  ),
  theme(
    "ember",
    "Brasa",
    { rail: "#140C08", railPanel: "#1C120D", railText: "#C8AE9E", railActive: "#36231A" },
    {
      bg: "#FBF6F3",
      surface: "#FFFFFF",
      surfaceAlt: "#F5EAE3",
      text: "#24130B",
      muted: "#7D6355",
      border: "#EBDCD2",
      accent: "#EA580C",
      accentText: "#FFFFFF",
      danger: "#DC2626",
    },
    {
      bg: "#1A1311",
      surface: "#231916",
      surfaceAlt: "#30231E",
      text: "#F8EEE9",
      muted: "#B39C90",
      border: "#3D2D26",
      accent: "#FB923C",
      accentText: "#2B1204",
      danger: "#F87171",
    },
  ),
  theme(
    "iris",
    "Iris",
    { rail: "#110B19", railPanel: "#181022", railText: "#BFAED6", railActive: "#2E1F42" },
    {
      bg: "#F8F5FC",
      surface: "#FFFFFF",
      surfaceAlt: "#F0E8F8",
      text: "#1C1028",
      muted: "#6E5B85",
      border: "#E5DAF1",
      accent: "#9333EA",
      accentText: "#FFFFFF",
      danger: "#DC2626",
    },
    {
      bg: "#1A1324",
      surface: "#221930",
      surfaceAlt: "#2E2241",
      text: "#F4EEFB",
      muted: "#AE9CC6",
      border: "#3A2C50",
      accent: "#C084FC",
      accentText: "#24073F",
      danger: "#F87171",
    },
  ),
];

/** "Your own": Graphite's neutrals with an accent the user picks from ACCENTS. */
export const CUSTOM_THEME = "custom";

export const ACCENTS = [
  "#2563EB",
  "#4F46E5",
  "#7C3AED",
  "#C026D3",
  "#DB2777",
  "#DC2626",
  "#EA580C",
  "#CA8A04",
  "#16A34A",
  "#0D9488",
  "#0891B2",
  "#475569",
] as const;
export const DEFAULT_ACCENT = ACCENTS[0];

export function customTheme(accent: string): ThemeDef {
  const base = THEMES[0] as ThemeDef;
  const lit = shade(accent, 0.3);
  return {
    id: CUSTOM_THEME,
    name: "",
    light: { ...base.light, accent, accentText: inkOn(accent) },
    dark: { ...base.dark, accent: lit, accentText: inkOn(lit) },
  };
}

export const THEME_IDS = [...THEMES.map((x) => x.id), CUSTOM_THEME];
export const DEFAULT_THEME = "graphite";

export const SCHEMES = ["system", "light", "dark"] as const;
export type Scheme = (typeof SCHEMES)[number];
