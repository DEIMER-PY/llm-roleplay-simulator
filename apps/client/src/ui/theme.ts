import { useColorScheme } from "react-native";

/**
 * Two layers: the "studio" (the call stage, always dark like a broadcast room, so the
 * on-air light reads instantly) and the "desk" (sidebar and thread, light or dark with
 * the system). Amber is reserved for whoever holds the floor; teal is for actions.
 */
export const studio = {
  ink: "#101C2E",
  wall: "#142338",
  table: "#1E3B45",
  tableEdge: "#2D5762",
  tableText: "#CFE3E6",
  onAir: "#F5B940",
  onAirSoft: "rgba(245, 185, 64, 0.22)",
  seatText: "#E9EEF5",
  seatMuted: "#93A1B5",
  plate: "rgba(10, 18, 31, 0.78)",
  control: "#22344D",
  controlOn: "#2F4A6B",
  hangUp: "#E5484D",
} as const;

const light = {
  bg: "#F1F3F6",
  surface: "#FFFFFF",
  surfaceAlt: "#E6EAF0",
  rail: "#101C2E",
  railText: "#C9D3E0",
  railActive: "#22344D",
  text: "#14202F",
  muted: "#5B6778",
  border: "#D5DCE5",
  accent: "#17807E",
  accentText: "#FFFFFF",
  danger: "#D93A3F",
};

const dark: typeof light = {
  bg: "#0E1828",
  surface: "#16243A",
  surfaceAlt: "#1F3149",
  rail: "#0A1220",
  railText: "#B4C0D0",
  railActive: "#1F3149",
  text: "#E9EEF5",
  muted: "#93A1B5",
  border: "#2A3B55",
  accent: "#4CC2BC",
  accentText: "#06201F",
  danger: "#F0656A",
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
  low: { boxShadow: "0 1px 2px rgba(10, 18, 31, 0.12)" },
  high: { boxShadow: "0 12px 32px rgba(10, 18, 31, 0.28)" },
} as const;
