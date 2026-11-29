import { type DirectorDecision, type TurnIntent, USER } from "@sim/contracts";
import { type DirectorContext, isUserTurnDue, lastTurn } from "./context.ts";

export type FallbackDirector = (ctx: DirectorContext) => DirectorDecision;

/**
 * Hard, deterministic rules applied on top of any director's proposal (spec §5.2).
 * The first rule that applies wins; a kept proposal is normalized so that its
 * addressee and intent are always consistent with the speaker.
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
  if (next === USER) {
    return scenario.userRole === "participant" ? normalize(proposed, ctx) : fallback(ctx);
  }
  if (!isCastMember(next, ctx)) return fallback(ctx);
  if (last?.speaker === next) return fallback(ctx);
  if (exceedsFairShare(next, ctx)) return fallback(ctx);
  return normalize(proposed, ctx);
}

function isCastMember(id: string, ctx: DirectorContext): boolean {
  return ctx.scenario.cast.some((p) => p.id === id);
}

function normalize(d: DirectorDecision, ctx: DirectorContext): DirectorDecision {
  const toUser = d.nextSpeaker === USER;
  const validAddressee =
    d.addressing !== undefined &&
    d.addressing !== d.nextSpeaker &&
    (isCastMember(d.addressing, ctx) ||
      (d.addressing === USER && ctx.scenario.userRole !== "observer"));
  const intent: TurnIntent = toUser
    ? "yield_to_user"
    : d.intent === "close" || d.intent === "yield_to_user"
      ? "follow_up"
      : d.intent;
  const normalized = { ...d, intent, addressing: validAddressee ? d.addressing : undefined };
  if (normalized.addressing === undefined) delete normalized.addressing;
  return normalized;
}

function exceedsFairShare(speaker: string, ctx: DirectorContext): boolean {
  const { fairnessWindow } = ctx.scenario.rules;
  const recentAi = ctx.transcript.filter((t) => t.speaker !== USER).slice(-fairnessWindow);
  const share = Math.ceil(fairnessWindow / ctx.scenario.cast.length);
  return recentAi.filter((t) => t.speaker === speaker).length > share;
}
