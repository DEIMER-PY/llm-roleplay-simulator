import { useEffect, useRef, useState } from "react";

/**
 * Eases a list of numbers toward `target` (ease-out cubic, one rAF loop per change).
 * With `instant` it jumps, which is what reduced motion asks for.
 */
export function useTween(target: readonly number[], ms: number, instant: boolean): number[] {
  const [value, setValue] = useState(() => [...target]);
  const latest = useRef(value);
  latest.current = value;
  const key = target.join(",");

  useEffect(() => {
    const goal = key.split(",").map(Number);
    if (instant) {
      setValue(goal);
      return;
    }
    const start = latest.current;
    const t0 = Date.now();
    let frame = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      const e = 1 - (1 - k) ** 3;
      setValue(goal.map((g, i) => (start[i] ?? g) + (g - (start[i] ?? g)) * e));
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key, ms, instant]);

  return value;
}
