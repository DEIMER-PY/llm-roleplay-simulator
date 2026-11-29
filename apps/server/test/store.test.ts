import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { SessionStore } from "../src/store.ts";

const turn = {
  id: "t1",
  speaker: "lead",
  intent: "ask" as const,
  text: "Hola",
  startedAt: 1,
  endedAt: 2,
};

function seeded() {
  const store = new SessionStore(":memory:");
  store.createSession({ id: "s1", scenarioId: "tech-panel", language: "es", createdAt: 10 });
  store.appendEvent("s1", {
    seq: 1,
    type: "turn.started",
    turnId: "t1",
    speaker: "lead",
    intent: "ask",
  });
  store.appendEvent("s1", { seq: 2, type: "turn.ended", turnId: "t1" });
  store.appendEvent("s1", { seq: 3, type: "user.spoke", turnId: "u1", text: "Hi" });
  return store;
}

describe("SessionStore", () => {
  it("keeps events in order and replays after a seq", () => {
    const store = seeded();
    expect(store.events("s1").map((e) => e.seq)).toEqual([1, 2, 3]);
    expect(store.events("s1", 2).map((e) => e.type)).toEqual(["user.spoke"]);
  });

  it("summarizes sessions, newest first, counting spoken turns", () => {
    const store = seeded();
    store.createSession({ id: "s2", scenarioId: "office-chaos", language: "en", createdAt: 20 });
    expect(store.list().map((s) => [s.id, s.turns, s.status])).toEqual([
      ["s2", 0, "live"],
      ["s1", 2, "live"],
    ]);
  });

  it("stores the final transcript and report when a session finishes", () => {
    const store = seeded();
    store.finish("s1", { endedAt: 99, transcript: [turn], report: "## Acta" });
    expect(store.session("s1")).toMatchObject({
      status: "ended",
      endedAt: 99,
      report: "## Acta",
      transcript: [turn],
    });
  });

  it("closes sessions interrupted by a restart with an aborted event", () => {
    const store = seeded();
    expect(store.closeInterrupted(50)).toBe(1);
    expect(store.session("s1")?.status).toBe("interrupted");
    expect(store.events("s1").at(-1)).toEqual({ seq: 4, type: "session.ended", reason: "aborted" });
    expect(store.closeInterrupted(60)).toBe(0);
  });

  it("deletes a session with its events", () => {
    const store = seeded();
    expect(store.remove("s1")).toBe(true);
    expect(store.events("s1")).toEqual([]);
    expect(store.remove("s1")).toBe(false);
  });

  it("stores settings and ignores values that no longer match the schema", () => {
    const store = new SessionStore(":memory:");
    const Schema = z.object({ a: z.number() });
    expect(store.getSetting("x", Schema)).toBeUndefined();
    store.setSetting("x", { a: 1 });
    store.setSetting("x", { a: 2 });
    expect(store.getSetting("x", Schema)).toEqual({ a: 2 });
    store.setSetting("x", { a: "bad" });
    expect(store.getSetting("x", Schema)).toBeUndefined();
  });

  describe("on disk", () => {
    let dir = "";
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    it("creates the folder and survives reopening", () => {
      dir = mkdtempSync(join(tmpdir(), "sim-store-"));
      const path = join(dir, "nested", "sim.db");
      const a = new SessionStore(path);
      a.createSession({ id: "s1", scenarioId: "tech-panel", language: "es", createdAt: 1 });
      a.close();
      const b = new SessionStore(path);
      expect(b.list().map((s) => s.id)).toEqual(["s1"]);
      b.close();
    });
  });
});
