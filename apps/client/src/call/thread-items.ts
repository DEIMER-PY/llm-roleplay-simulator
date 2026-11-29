import type { RoomState, RoomTurn } from "../room/reducer.ts";

/** Thread rows: turns, with a separator wherever the agenda changed. */
export type ThreadItem =
  | { kind: "turn"; key: string; turn: RoomTurn }
  | { kind: "topic"; key: string; topic: string };

export function threadItems(turns: RoomTurn[], agenda: RoomState["agenda"]): ThreadItem[] {
  const items: ThreadItem[] = [];
  let next = 0;
  const flush = (upTo: number) => {
    for (; next < agenda.length && (agenda[next]?.atTurn ?? 0) <= upTo; next++) {
      const a = agenda[next];
      if (a) items.push({ kind: "topic", key: `topic-${next}`, topic: a.topic });
    }
  };
  turns.forEach((turn, i) => {
    flush(i);
    items.push({ kind: "turn", key: turn.id, turn });
  });
  flush(Number.POSITIVE_INFINITY);
  return items;
}
