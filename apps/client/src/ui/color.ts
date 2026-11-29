/** Mixes a #rrggbb color toward black (amount < 0) or white (amount > 0). */
export function shade(hex: string, amount: number): string {
  const target = amount < 0 ? 0 : 255;
  const k = Math.abs(amount);
  const channel = (i: number) => {
    const v = Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    return Math.round(v + (target - v) * k)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

/** Perceived brightness of a #rrggbb colour, 0 (black) to 1 (white). */
export function luma(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/** Black or white, whichever reads better on a #rrggbb background. */
export function inkOn(hex: string): string {
  return luma(hex) > 0.55 ? "#09090B" : "#FFFFFF";
}

/** `color`, unless it nearly disappears on `background`; then `fallback`. */
export function visibleOn(color: string, background: string, fallback: string): string {
  return Math.abs(luma(color) - luma(background)) < 0.22 ? fallback : color;
}
