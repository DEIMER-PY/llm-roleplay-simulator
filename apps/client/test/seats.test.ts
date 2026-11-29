import { type ScenarioDefinition, ScenarioDefinitionSchema } from "@sim/contracts";
import { describe, expect, it } from "vitest";
import { buildSeats, seatLayout } from "../src/call/seats.ts";
import { initialRoom } from "../src/room/reducer.ts";

const persona = (id: string) => ({
  id,
  name: id.toUpperCase(),
  role: { es: `rol ${id}`, en: `role ${id}` },
  traits: { tone: "x", verbosity: "normal", assertiveness: 3 },
  model: { kind: "model", id },
  color: "#123456",
});

const scenario = (userRole: ScenarioDefinition["userRole"]): ScenarioDefinition =>
  ScenarioDefinitionSchema.parse({
    id: "s",
    kind: "panel",
    title: { es: "t", en: "t" },
    premise: { es: "p", en: "p" },
    languages: ["es", "en"],
    userRole,
    cast: [persona("a"), persona("b"), persona("c")],
    report: "evaluation",
  });

const you = { name: "Tú", caption: "Participas", color: "#fff" };

describe("seatLayout", () => {
  it("puts the user at the bottom and spreads personas around the rest", () => {
    const { user, personas } = seatLayout(3, true);
    expect(user).toEqual({ x: 0, y: 1 });
    expect(personas).toEqual([
      { x: -1, y: 0 },
      { x: 0, y: -1 },
      { x: 1, y: 0 },
    ]);
  });

  it("gives the head of the table to the first persona when nobody else sits", () => {
    const { user, personas } = seatLayout(2, false);
    expect(user).toBeUndefined();
    expect(personas[0]).toEqual({ x: 0, y: -1 });
    expect(personas[1]).toEqual({ x: 0, y: 1 });
  });
});

describe("buildSeats", () => {
  it("marks the speaker and whoever they address", () => {
    const seats = buildSeats(
      scenario("participant"),
      "es",
      {
        ...initialRoom,
        speaking: "a",
        turns: [{ id: "1", speaker: "a", addressing: "user", text: "", state: "streaming" }],
      },
      you,
    );
    expect(seats.map((s) => s.id)).toEqual(["a", "b", "c", "user"]);
    expect(seats.find((s) => s.id === "a")).toMatchObject({ speaking: true, addressed: false });
    expect(seats.find((s) => s.id === "user")).toMatchObject({ addressed: true, isUser: true });
  });

  it("lights the user's seat when it is their turn and shows a raised hand", () => {
    const seats = buildSeats(
      scenario("audience"),
      "es",
      { ...initialRoom, status: "awaiting_user", handRaised: true },
      you,
    );
    expect(seats.at(-1)).toMatchObject({ speaking: true, handRaised: true });
  });

  it("has no user seat for observers", () => {
    const seats = buildSeats(scenario("observer"), "en", initialRoom, you);
    expect(seats.some((s) => s.isUser)).toBe(false);
    expect(seats[0]?.caption).toBe("role a");
  });
});

describe("buildSeats moods and gaze", () => {
  it("shows each persona's latest mood and a thinking face while it prepares", () => {
    const seats = buildSeats(
      scenario("participant"),
      "es",
      {
        ...initialRoom,
        thinking: "b",
        turns: [
          { id: "1", speaker: "a", text: "x", state: "done", mood: "happy" },
          { id: "2", speaker: "a", text: "y", state: "done", mood: "annoyed" },
        ],
      },
      you,
    );
    expect(seats.find((s) => s.id === "a")?.mood).toBe("annoyed");
    expect(seats.find((s) => s.id === "b")?.mood).toBe("thinking");
    expect(seats.find((s) => s.id === "c")?.mood).toBe("neutral");
  });

  it("turns listeners toward the speaker and the speaker toward its addressee", () => {
    // layout with user: a (-1,0), b (0,-1), c (1,0), user (0,1)
    const seats = buildSeats(
      scenario("participant"),
      "es",
      {
        ...initialRoom,
        speaking: "a",
        turns: [{ id: "1", speaker: "a", addressing: "c", text: "", state: "streaming" }],
      },
      you,
    );
    const look = (id: string) => seats.find((s) => s.id === id)?.lookX ?? Number.NaN;
    expect(look("c")).toBeLessThan(0); // a sits to c's left
    expect(look("a")).toBeGreaterThan(0); // a looks at c
    expect(Math.abs(look("b"))).toBeLessThanOrEqual(1);
  });

  it("gives personas a stable avatar look", () => {
    const seats = buildSeats(scenario("observer"), "es", initialRoom, you);
    expect(seats[0]?.avatar).toEqual(
      buildSeats(scenario("observer"), "es", initialRoom, you)[0]?.avatar,
    );
    expect(seats[0]?.avatar?.shirt).toMatch(/^#/);
  });
});
