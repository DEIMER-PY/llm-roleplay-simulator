import type { MemoryNote, MemoryNoteInput } from "@sim/contracts";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { api } from "./client.ts";

/** How often to look again while a call that just ended is still being written down. */
const PENDING_POLL_MS = 1500;

/**
 * A scenario's team memory; refreshed when the screen gains focus (a call may have added
 * notes) and, while the server is still writing a call down, until it is done.
 */
export function useMemory(scenarioId: string) {
  const [notes, setNotes] = useState<MemoryNote[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const memory = await api.memory.list.query({ scenarioId });
      setNotes(memory.notes);
      setPending(memory.pending);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [scenarioId]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  useEffect(() => {
    if (!pending) return;
    const id = setTimeout(() => void refresh(), PENDING_POLL_MS);
    return () => clearTimeout(id);
  }, [pending, refresh]);

  const act = useCallback(
    async (action: () => Promise<unknown>) => {
      try {
        await action();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
      await refresh();
    },
    [refresh],
  );

  return {
    notes,
    pending,
    error,
    add: (note: MemoryNoteInput) => act(() => api.memory.add.mutate({ scenarioId, ...note })),
    remove: (id: string) => act(() => api.memory.remove.mutate({ id })),
    clear: () => act(() => api.memory.clear.mutate({ scenarioId })),
  };
}
