import type { DirectorDecision } from "@sim/contracts";
import type { DirectorPolicy } from "../ports.ts";
import type { DirectorContext } from "./context.ts";
import { type HeuristicDirector, pickHeuristic } from "./heuristic.ts";
import { enforceTurnRules } from "./turn-rules.ts";

export interface DirectorOutcome {
  decision: DirectorDecision;
  source: "llm" | "heuristic";
}

/** Tries the primary director, falls back to the heuristic one, and always applies the hard rules. */
export class ResilientDirector {
  constructor(
    private readonly primary: DirectorPolicy,
    private readonly fallback: HeuristicDirector,
    private readonly primarySource: DirectorOutcome["source"] = "llm",
  ) {}

  async decide(ctx: DirectorContext): Promise<DirectorOutcome> {
    let proposed: DirectorDecision;
    let source = this.primarySource;
    try {
      proposed = await this.primary.decide(ctx);
    } catch {
      proposed = await this.fallback.decide(ctx);
      source = "heuristic";
    }
    return { decision: enforceTurnRules(proposed, ctx, pickHeuristic), source };
  }
}
