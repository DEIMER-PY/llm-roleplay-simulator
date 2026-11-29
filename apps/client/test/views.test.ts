import { describe, expect, it } from "vitest";
import { galleryGrid, nextView, VIEWS } from "../src/call/views.ts";

describe("nextView", () => {
  it("cycles table → speaker → gallery → table", () => {
    expect(VIEWS.map(nextView)).toEqual(["speaker", "gallery", "table"]);
  });
});

describe("galleryGrid", () => {
  it("lays four people out 2×2 in a landscape box", () => {
    expect(galleryGrid(4, 820, 620, 20).cols).toBe(2);
  });

  it("uses one row on a wide, short box and one column on a tall, narrow one", () => {
    expect(galleryGrid(3, 1200, 300, 10).cols).toBe(3);
    expect(galleryGrid(3, 300, 1200, 10).cols).toBe(1);
  });

  it("never makes tiles bigger than the box", () => {
    for (const n of [1, 2, 5, 8]) {
      const g = galleryGrid(n, 640, 480, 12);
      const rows = Math.ceil(n / g.cols);
      expect(g.cols * g.tileW + (g.cols - 1) * 12).toBeLessThanOrEqual(640);
      expect(rows * g.tileH + (rows - 1) * 12).toBeLessThanOrEqual(480);
    }
  });
});
