import { useCallback, useEffect, useReducer, useState } from "react";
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

  const run = useCallback(async (action: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await action();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const say = useCallback(
    (text: string) => run(() => api.session.say.mutate({ sessionId, text })),
    [run, sessionId],
  );
  const raiseHand = useCallback(
    () => run(() => api.session.raiseHand.mutate({ sessionId })),
    [run, sessionId],
  );
  const end = useCallback(() => run(() => api.session.end.mutate({ sessionId })), [run, sessionId]);

  return { room, connection, actionError, say, raiseHand, end };
}
