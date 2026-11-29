import { type Language, type ScenarioDefinition, type Speaker, USER } from "@sim/contracts";
import type { RoomState } from "../room/reducer.ts";

export interface Point {
  /** Unit-ellipse coordinates: -1..1, y grows downwards. */
  x: number;
  y: number;
}

export interface SeatView extends Point {
  id: Speaker;
  name: string;
  caption: string;
  color: string;
  isUser: boolean;
  /** Holds the floor right now. */
  speaking: boolean;
  /** The current speaker is talking to this seat. */
  addressed: boolean;
  /** Hand raised (user only). */
  handRaised: boolean;
}

/** Rounded, with -0 folded into 0 so positions compare cleanly. */
const round = (n: number) => Math.round(n * 1000) / 1000 + 0;
const toPoint = (deg: number): Point => ({
  x: round(Math.cos((deg * Math.PI) / 180)),
  y: round(Math.sin((deg * Math.PI) / 180)),
});

/**
 * Seats around an oval table. The user, when present, sits at the bottom facing the
 * table (first-person view); personas share the rest of the arc evenly. Without a user
 * the first persona takes the head of the table.
 */
export function seatLayout(
  personas: number,
  withUser: boolean,
): { personas: Point[]; user?: Point } {
  if (!withUser) {
    return {
      personas: Array.from({ length: personas }, (_, i) => toPoint(-90 + (360 / personas) * i)),
    };
  }
  const step = 360 / (personas + 1);
  return {
    personas: Array.from({ length: personas }, (_, i) => toPoint(90 + step * (i + 1))),
    user: toPoint(90),
  };
}

/** Everything the stage draws for each seat, derived from the scenario and room state. */
export function buildSeats(
  scenario: ScenarioDefinition,
  language: Language,
  room: Pick<RoomState, "speaking" | "turns" | "status" | "handRaised">,
  you: { name: string; caption: string; color: string },
): SeatView[] {
  const withUser = scenario.userRole !== "observer";
  const layout = seatLayout(scenario.cast.length, withUser);
  const current = room.speaking
    ? room.turns.findLast((t) => t.speaker === room.speaking)
    : undefined;
  const addressed = current?.addressing;

  const seats: SeatView[] = scenario.cast.map((p, i) => ({
    ...(layout.personas[i] ?? { x: 0, y: 0 }),
    id: p.id,
    name: p.name,
    caption: p.role[language],
    color: p.color,
    isUser: false,
    speaking: room.speaking === p.id,
    addressed: addressed === p.id,
    handRaised: false,
  }));
  if (withUser && layout.user) {
    seats.push({
      ...layout.user,
      id: USER,
      name: you.name,
      caption: you.caption,
      color: you.color,
      isUser: true,
      speaking: room.status === "awaiting_user",
      addressed: addressed === USER,
      handRaised: room.handRaised,
    });
  }
  return seats;
}
