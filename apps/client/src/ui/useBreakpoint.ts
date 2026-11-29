import { useWindowDimensions } from "react-native";

export type Breakpoint = "compact" | "medium" | "wide";

/** compact: phones · medium: tablets / narrow windows · wide: desktop with sidebar. */
export function useBreakpoint(): Breakpoint {
  const { width } = useWindowDimensions();
  return width >= 1100 ? "wide" : width >= 760 ? "medium" : "compact";
}
