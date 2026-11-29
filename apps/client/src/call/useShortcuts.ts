import { useEffect, useRef } from "react";
import { Platform } from "react-native";

export interface Shortcut {
  down?: () => void;
  /** Released (for hold-to-talk). */
  up?: () => void;
}

/** Keys as `KeyboardEvent.key`, lower-cased; " " is the space bar. */
export type Shortcuts = Partial<Record<string, Shortcut>>;

const typing = (target: EventTarget | null) => {
  const el = target as { tagName?: string; isContentEditable?: boolean } | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || !!el.isContentEditable);
};

/**
 * Keyboard shortcuts for the call (web only; native has no hardware keyboard to speak of).
 * Ignored while typing in a field, except Escape. Key repeat is ignored.
 */
export function useShortcuts(shortcuts: Shortcuts, enabled = true): void {
  const latest = useRef(shortcuts);
  latest.current = shortcuts;

  useEffect(() => {
    if (Platform.OS !== "web" || !enabled || typeof document === "undefined") return;
    const handle = (kind: "down" | "up") => (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key !== "Escape" && typing(e.target)) return;
      const action = latest.current[key]?.[kind];
      if (!action) return;
      e.preventDefault();
      if (kind === "down" && e.repeat) return;
      action();
    };
    const onDown = handle("down");
    const onUp = handle("up");
    document.addEventListener("keydown", onDown);
    document.addEventListener("keyup", onUp);
    return () => {
      document.removeEventListener("keydown", onDown);
      document.removeEventListener("keyup", onUp);
    };
  }, [enabled]);
}
