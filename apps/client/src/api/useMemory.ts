import type { MemoryNote, MemoryNoteInput } from "@sim/contracts";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { api } from "./client.ts";

/** A scenario's team memory; refreshed when the screen gains focus (a call may have added notes). */
export function useMemory(scenarioId: string) {
  const [notes, setNotes] = useState<MemoryNote[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setNotes(await api.memory.list.query({ scenarioId }));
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
    error,
    add: (note: MemoryNoteInput) => act(() => api.memory.add.mutate({ scenarioId, ...note })),
    remove: (id: string) => act(() => api.memory.remove.mutate({ id })),
    clear: () => act(() => api.memory.clear.mutate({ scenarioId })),
  };
}
