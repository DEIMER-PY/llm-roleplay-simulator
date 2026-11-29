import type { SessionSummary } from "@sim/contracts";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { api } from "./client.ts";

/** Recent calls from the server's SQLite history; refreshed whenever the screen gains focus. */
export function useHistory() {
  const [items, setItems] = useState<SessionSummary[]>([]);

  const refresh = useCallback(async () => {
    try {
      setItems(await api.history.list.query());
    } catch {
      // The lobby already reports a missing server; history just stays empty.
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const remove = useCallback(
    async (sessionId: string) => {
      await api.history.remove.mutate({ sessionId });
      await refresh();
    },
    [refresh],
  );

  return { items, refresh, remove };
}
