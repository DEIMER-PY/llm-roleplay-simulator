import { type DirectorDecision, USER } from "@sim/contracts";
import { type DirectorContext, isUserTurnDue, lastTurn } from "./context.ts";

export type FallbackDirector = (ctx: DirectorContext) => DirectorDecision;

/**
 * Hard, deterministic rules applied on top of any director's proposal.
 * The first rule that applies wins; see spec §5.2.
 */
export function enforceTurnRules(
  proposed: DirectorDecision,
  ctx: DirectorContext,
  fallback: FallbackDirector,
): DirectorDecision {
  const { scenario, transcript } = ctx;
  const last = lastTurn(transcript);

  if (transcript.length >= scenario.rules.maxTurns) {
    const speaker = last && last.speaker !== USER ? last.speaker : scenario.cast[0]?.id;
    return { nextSpeaker: speaker ?? USER, intent: "close", reason: "max_turns" };
  }

  const due = isUserTurnDue(ctx);
  if (due) return { nextSpeaker: USER, intent: "yield_to_user", reason: due };

  const next = proposed.nextSpeaker;
  if (next === USER) return scenario.userRole === "observer" ? fallback(ctx) : proposed;
  if (!scenario.cast.some((p) => p.id === next)) return fallback(ctx);
  if (last?.speaker === next && last.addressing !== next) return fallback(ctx);
  if (exceedsFairShare(next, ctx)) return fallback(ctx);
  return proposed;
}

function exceedsFairShare(speaker: string, ctx: DirectorContext): boolean {
  const { fairnessWindow } = ctx.scenario.rules;
  const recentAi = ctx.transcript.filter((t) => t.speaker !== USER).slice(-fairnessWindow);
  const share = Math.ceil(fairnessWindow / ctx.scenario.cast.length);
  return recentAi.filter((t) => t.speaker === speaker).length > share;
}
