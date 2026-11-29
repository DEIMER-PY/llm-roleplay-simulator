import type { LlmPort } from "@sim/core";

/**
 * Rewrites model ids before they reach the provider, so scenarios can keep portable names
 * ("persona-fast") while each user maps them to whatever their provider offers.
 */
export function withAliases(llm: LlmPort, aliases: Readonly<Record<string, string>>): LlmPort {
  return {
    streamText(req) {
      const target = aliases[req.model.id]?.trim();
      return llm.streamText(target ? { ...req, model: { ...req.model, id: target } } : req);
    },
  };
}
