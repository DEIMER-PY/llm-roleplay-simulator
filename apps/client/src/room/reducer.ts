import {
  type CallMetrics,
  type DirectorDecision,
  type Mood,
  type SessionEvent,
  type Speaker,
  type TurnIntent,
  USER,
} from "@sim/contracts";

export interface RoomTurn {
  id: string;
  speaker: Speaker;
  addressing?: Speaker;
  intent?: TurnIntent;
  text: string;
  state: "streaming" | "done" | "error";
  error?: string;
  metrics?: CallMetrics;
  mood?: Mood;
  interrupted?: boolean;
}

export interface RoomReport {
  text: string;
  state: "none" | "streaming" | "done" | "error";
  error?: string;
}

export interface RoomState {
  lastSeq: number;
  turns: RoomTurn[];
  speaking: Speaker | null;
  status: "running" | "awaiting_user" | "reporting" | "ended";
  handRaised: boolean;
  report: RoomReport;
  /** Latest floor decision, shown on the table so the moderation is visible. */
  decision: DirectorDecision | null;
  /** Today's agenda, when the user set one. */
  topic?: string;
}

export const initialRoom: RoomState = {
  lastSeq: 0,
  turns: [],
  speaking: null,
  status: "running",
  handRaised: false,
  report: { text: "", state: "none" },
  decision: null,
};

/** Pure projection of the server's event log into what the room screen renders. */
export function reduceRoom(state: RoomState, event: SessionEvent): RoomState {
  if (event.seq <= state.lastSeq) return state; // replayed after a reconnect
  const s = { ...state, lastSeq: event.seq };
  switch (event.type) {
    case "director.decided": {
      const next = { ...s, decision: event.decision };
      return event.decision.nextSpeaker === USER ? { ...next, status: "awaiting_user" } : next;
    }
    case "turn.started":
      return {
        ...s,
        status: "running",
        speaking: event.speaker,
        turns: [
          ...s.turns,
          {
            id: event.turnId,
            speaker: event.speaker,
            addressing: event.addressing,
            intent: event.intent,
            text: "",
            state: "streaming",
          },
        ],
      };
    case "turn.delta":
      return { ...s, turns: patch(s.turns, event.turnId, (t) => ({ text: t.text + event.text })) };
    case "turn.ended":
      return {
        ...s,
        speaking: null,
        turns: patch(s.turns, event.turnId, () =>
          event.error
            ? { state: "error", error: event.error, metrics: event.metrics }
            : { state: "done", metrics: event.metrics },
        ),
      };
    case "turn.mood":
      return { ...s, turns: patch(s.turns, event.turnId, () => ({ mood: event.mood })) };
    case "turn.interrupted":
      return { ...s, turns: patch(s.turns, event.turnId, () => ({ interrupted: true })) };
    case "topic.changed":
      return { ...s, topic: event.topic };
    case "user.reacted":
      return s;
    case "hand.raised":
      return { ...s, handRaised: true };
    case "user.spoke":
      return {
        ...s,
        status: "running",
        handRaised: false,
        turns: [...s.turns, { id: event.turnId, speaker: USER, text: event.text, state: "done" }],
      };
    case "report.delta":
      return {
        ...s,
        status: "reporting",
        speaking: null,
        report: { text: s.report.text + event.text, state: "streaming" },
      };
    case "report.ended":
      return {
        ...s,
        report: event.error
          ? { text: s.report.text, state: "error", error: event.error }
          : { text: s.report.text, state: "done" },
      };
    case "session.ended":
      return { ...s, status: "ended", speaking: null };
  }
}

function patch(
  turns: RoomTurn[],
  id: string,
  change: (t: RoomTurn) => Partial<RoomTurn>,
): RoomTurn[] {
  return turns.map((t) => (t.id === id ? { ...t, ...change(t) } : t));
}
