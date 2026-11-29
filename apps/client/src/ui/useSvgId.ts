import { useId } from "react";

/**
 * A gradient id unique to this instance. SVG ids are global on the web: two screens in the
 * stack drawing the same `id` make the hidden one's gradient win, and the visible one
 * renders empty.
 */
export function useSvgId(prefix: string): string {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}
