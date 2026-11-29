import { DIRECTOR_MODEL, REPORTER_MODEL, type ScenarioDefinition } from "@sim/contracts";

export interface ModelSlot {
  /** Model id the app asks for (a portable combo name or a concrete id). */
  id: string;
  /** Who uses it: persona names, plus "director"/"reporter" markers. */
  users: string[];
}

/**
 * Every distinct model id the app may request, with who requests it, so the settings
 * screen can map each one to a model the user's provider actually has.
 */
export function modelSlots(
  scenarios: readonly ScenarioDefinition[],
  labels: { director: string; reporter: string },
): ModelSlot[] {
  const slots = new Map<string, Set<string>>([
    [DIRECTOR_MODEL, new Set([labels.director])],
    [REPORTER_MODEL, new Set([labels.reporter])],
  ]);
  for (const sc of scenarios) {
    for (const p of sc.cast) {
      const users = slots.get(p.model.id) ?? new Set<string>();
      users.add(p.name);
      slots.set(p.model.id, users);
    }
  }
  return [...slots].map(([id, users]) => ({ id, users: [...users] }));
}

/** Up to `max` provider models containing every word typed, best (shortest) first. */
export function suggest(models: readonly string[], query: string, max = 5): string[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return models
    .filter((m) => words.every((w) => m.toLowerCase().includes(w)))
    .sort((a, b) => a.length - b.length)
    .slice(0, max);
}
