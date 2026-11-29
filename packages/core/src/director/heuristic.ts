import { type DirectorDecision, USER } from "@sim/contracts";
import type { DirectorPolicy } from "../ports.ts";
import { type DirectorContext, isUserTurnDue, lastTurn } from "./context.ts";

/** Deterministic, LLM-free choice: whoever spoke longest ago, never the last speaker. */
export function pickHeuristic(ctx: DirectorContext): DirectorDecision {
  const due = isUserTurnDue(ctx);
  if (due) return { nextSpeaker: USER, intent: "yield_to_user", reason: due };

  const last = lastTurn(ctx.transcript);
  const lastSpokeAt = (id: string) => ctx.transcript.findLastIndex((t) => t.speaker === id);
  const candidates = ctx.scenario.cast.filter((p) => p.id !== last?.speaker);
  const next = candidates.reduce((best, p) =>
    lastSpokeAt(p.id) < lastSpokeAt(best.id) ? p : best,
  );

  return {
    nextSpeaker: next.id,
    addressing: last?.speaker,
    intent: !last ? "ask" : last.speaker === USER ? "follow_up" : "rebut",
    reason: "heuristic",
  };
}

export class HeuristicDirector implements DirectorPolicy {
  async decide(ctx: DirectorContext): Promise<DirectorDecision> {
    return pickHeuristic(ctx);
  }
}
