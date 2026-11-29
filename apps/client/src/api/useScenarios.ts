import type { ScenarioDefinition } from "@sim/contracts";
import { useEffect, useState } from "react";
import { api } from "./client.ts";

let cache: Promise<readonly ScenarioDefinition[]> | undefined;

/** Scenarios never change while the app runs, so one request is shared by every screen. */
export function useScenarios() {
  const [scenarios, setScenarios] = useState<readonly ScenarioDefinition[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    cache ??= api.scenarios.list.query();
    let alive = true;
    cache.then(
      (list) => alive && setScenarios(list),
      (err: unknown) => {
        cache = undefined;
        if (alive) setError(err instanceof Error ? err.message : String(err));
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  return { scenarios, error };
}
