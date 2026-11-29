import { useColorScheme } from "react-native";

const light = {
  bg: "#f6f5f2",
  surface: "#ffffff",
  surfaceAlt: "#eeece7",
  text: "#1c1b19",
  muted: "#6b6862",
  border: "#dedad2",
  accent: "#3d5afe",
  accentText: "#ffffff",
  danger: "#c62828",
  userBubble: "#3d5afe",
};

const dark: typeof light = {
  bg: "#121212",
  surface: "#1c1c1e",
  surfaceAlt: "#26262a",
  text: "#f2f1ee",
  muted: "#a3a09a",
  border: "#34343a",
  accent: "#7c8cff",
  accentText: "#0d0d10",
  danger: "#ef5350",
  userBubble: "#4c63ff",
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === "dark" ? dark : light;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { sm: 8, md: 14, pill: 999 } as const;
