import type { DirectorDecision } from "@sim/contracts";
import type { DirectorContext } from "./director/context.ts";

export interface DirectorPolicy {
  decide(ctx: DirectorContext): Promise<DirectorDecision>;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}
