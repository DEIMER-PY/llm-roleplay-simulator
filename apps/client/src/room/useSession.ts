import type { Reaction } from "@sim/contracts";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { api } from "../api/client.ts";
import { initialRoom, reduceRoom } from "./reducer.ts";

/**
 * Follows a session's event stream (tRPC subscription over SSE; reconnects resume
 * from the last seen event id) and exposes the room state plus the user's actions.
 */
export function useSession(sessionId: string) {
  const [room, dispatch] = useReducer(reduceRoom, initialRoom);
  const [connection, setConnection] = useState<"connecting" | "live" | "error">("connecting");
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const sub = api.session.events.subscribe(
      { sessionId, lastEventId: null },
      {
        onStarted: () => setConnection("live"),
        onData: (tracked) => dispatch(tracked.data),
        onError: () => setConnection("error"),
      },
    );
    return () => sub.unsubscribe();
  }, [sessionId]);

  const actions = useMemo(() => {
    const run = async (action: () => Promise<unknown>) => {
      setActionError(null);
      try {
        await action();
      } catch (err) {
        setActionError(err instanceof Error ? err.message : String(err));
      }
    };
    /** Background signals (acks, pacing) must never surface as errors to the user. */
    const quiet = (action: () => Promise<unknown>) => {
      action().catch(() => {});
    };
    const s = api.session;
    return {
      say: (text: string) => run(() => s.say.mutate({ sessionId, text })),
      raiseHand: () => run(() => s.raiseHand.mutate({ sessionId })),
      end: () => run(() => s.end.mutate({ sessionId })),
      setTopic: (topic: string) => run(() => s.setTopic.mutate({ sessionId, topic })),
      interrupt: () => run(() => s.interrupt.mutate({ sessionId })),
      react: (reaction: Reaction) => run(() => s.react.mutate({ sessionId, reaction })),
      introductions: () => run(() => s.round.mutate({ sessionId, round: "intro" })),
      ack: (turnId: string) => quiet(() => s.ack.mutate({ sessionId, turnId })),
      setPacing: (voice: boolean) => quiet(() => s.setPacing.mutate({ sessionId, voice })),
    };
  }, [sessionId]);

  const clearError = useCallback(() => setActionError(null), []);
  return { room, connection, actionError, clearError, ...actions };
}
