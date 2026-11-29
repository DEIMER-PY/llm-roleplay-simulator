import { type Language, type ScenarioDefinition, type Turn, USER } from "@sim/contracts";

export interface DirectorContext {
  scenario: ScenarioDefinition;
  language: Language;
  transcript: readonly Turn[];
  handRaised: boolean;
  /** Today's agenda, when the user set one. */
  topic?: string;
  /** Notes the team kept from previous meetings. */
  memory?: readonly string[];
}

export function aiTurnsSinceUser(transcript: readonly Turn[]): number {
  let count = 0;
  for (let i = transcript.length - 1; i >= 0; i--) {
    if (transcript[i]?.speaker === USER) break;
    count++;
  }
  return count;
}

export function lastTurn(transcript: readonly Turn[]): Turn | undefined {
  return transcript[transcript.length - 1];
}

export function isUserTurnDue(ctx: DirectorContext): "hand_raised" | "user_turn_due" | null {
  const role = ctx.scenario.userRole;
  if (role === "observer") return null;
  if (ctx.handRaised) return "hand_raised";
  if (
    role === "participant" &&
    aiTurnsSinceUser(ctx.transcript) >= ctx.scenario.rules.maxConsecutiveAiTurns
  ) {
    return "user_turn_due";
  }
  return null;
}
