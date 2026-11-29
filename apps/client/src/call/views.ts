import { useCallback, useState } from "react";

export const VIEWS = ["table", "speaker", "gallery"] as const;
export type CallView = (typeof VIEWS)[number];

const KEY = "sim.call.view";

/** Browser storage can be missing or throw (private mode, native): treat it as optional. */
function load(): CallView {
  try {
    const v = globalThis.localStorage?.getItem(KEY);
    return VIEWS.find((x) => x === v) ?? "table";
  } catch {
    return "table";
  }
}

function save(view: CallView): void {
  try {
    globalThis.localStorage?.setItem(KEY, view);
  } catch {
    // not persisted; the choice still applies to this call
  }
}

export function nextView(view: CallView): CallView {
  return VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length] ?? "table";
}

/** The call layout, remembered between calls on this device. */
export function useCallView(): [CallView, () => void] {
  const [view, setView] = useState<CallView>(load);
  const cycle = useCallback(() => {
    setView((v) => {
      const next = nextView(v);
      save(next);
      return next;
    });
  }, []);
  return [view, cycle];
}

/**
 * The gallery grid that makes tiles as large as possible for `n` participants in a
 * `width`×`height` box, keeping tiles at `aspect` (width / height).
 */
export function galleryGrid(
  n: number,
  width: number,
  height: number,
  gap: number,
  aspect = 4 / 3,
): { cols: number; tileW: number; tileH: number } {
  let best = { cols: 1, tileW: 0, tileH: 0 };
  for (let cols = 1; cols <= Math.max(1, n); cols++) {
    const rows = Math.ceil(n / cols);
    const byWidth = (width - gap * (cols - 1)) / cols;
    const byHeight = ((height - gap * (rows - 1)) / rows) * aspect;
    const tileW = Math.max(0, Math.floor(Math.min(byWidth, byHeight)));
    if (tileW > best.tileW) best = { cols, tileW, tileH: Math.floor(tileW / aspect) };
  }
  return best;
}
