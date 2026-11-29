import { describe, expect, it } from "vitest";
import { FloorBusyError } from "../../src/errors.ts";
import { Floor } from "../../src/session/floor.ts";

describe("Floor", () => {
  it("rejects a second holder", () => {
    const f = new Floor();
    f.take("lead");
    expect(() => f.take("pm")).toThrow(FloorBusyError);
  });

  it("ignores release from a non-holder", () => {
    const f = new Floor();
    f.take("lead");
    f.release("pm");
    expect(f.holder).toBe("lead");
    f.release("lead");
    expect(f.holder).toBeNull();
  });
});
