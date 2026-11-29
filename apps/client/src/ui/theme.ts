import { useColorScheme } from "react-native";

/**
 * Two layers: the "studio" (the call, always dark like a late-night voice channel, so the
 * speaking ring reads instantly) and the "desk" (lists, settings and the thread, light or
 * dark with the system). Green rings whoever is speaking (the voice-chat convention); iris
 * violet is for actions; each kind of scenario has its own signal colour.
 */
export const studio = {
  ink: "#0B0D17",
  wall: "#131628",
  /** Table top: a warm walnut so the room reads as a room, not as another panel. */
  table: "#5A3D2B",
  tableTop: "#7A5338",
  tableEdge: "#3B271B",
  tableText: "#F6E7D6",
  chair: "#232842",
  /** Video tiles (gallery and speaker views). */
  tile: "#1C2140",
  onAir: "#3BD68A",
  onAirSoft: "rgba(59, 214, 138, 0.22)",
  seatText: "#ECEEFA",
  seatMuted: "#9BA2C4",
  plate: "rgba(9, 11, 22, 0.82)",
  control: "#1F2440",
  controlOn: "#2C3358",
  hangUp: "#F04E5E",
} as const;

/** Signal colour per scenario kind: sidebar tiles, chips and the lobby banner. */
export const kindColor = {
  meeting: "#7C6CFF",
  panel: "#2FB8E8",
  debate: "#FF7A59",
  immersion: "#F5B83D",
  benchmark: "#3BD68A",
} as const;

const light = {
  bg: "#F3F4FA",
  surface: "#FFFFFF",
  surfaceAlt: "#ECEEF8",
  rail: "#0F1222",
  railPanel: "#151931",
  railText: "#B9BFDB",
  railActive: "#252B4D",
  text: "#151829",
  muted: "#5D6386",
  border: "#DDE0EF",
  accent: "#6A5AF9",
  accentText: "#FFFFFF",
  danger: "#E0384B",
};

const dark: typeof light = {
  bg: "#171A2C",
  surface: "#1E2238",
  surfaceAlt: "#272C47",
  rail: "#0D1020",
  railPanel: "#13172B",
  railText: "#AEB5D6",
  railActive: "#252B4D",
  text: "#ECEEFA",
  muted: "#9BA2C4",
  border: "#2F3557",
  accent: "#8B7CFF",
  accentText: "#100B33",
  danger: "#FF6474",
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === "dark" ? dark : light;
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
