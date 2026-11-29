import { HeuristicDirector } from "@sim/core";
import { createMockLlm } from "@sim/llm";
import { SessionHub } from "../src/hub.ts";

export function testHub(): SessionHub {
  let id = 0;
  return new SessionHub({
    llm: createMockLlm({ delayMs: 0, random: () => 0 }),
    director: new HeuristicDirector(),
    directorSource: "heuristic",
    clock: { now: () => Date.now() },
    newId: () => `id-${++id}`,
    reporter: { kind: "model", id: "mock" },
  });
}
