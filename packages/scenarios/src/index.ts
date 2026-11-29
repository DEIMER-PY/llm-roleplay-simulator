import { type ScenarioDefinition, ScenarioDefinitionSchema } from "@sim/contracts";
import { incidentBenchmark } from "./catalog/incident-benchmark.ts";
import { officeChaos } from "./catalog/office-chaos.ts";
import { openMeeting } from "./catalog/open-meeting.ts";
import { projectTeam } from "./catalog/project-team.ts";
import { rustVsCDebate } from "./catalog/rust-vs-c-debate.ts";
import { techPanel } from "./catalog/tech-panel.ts";

/** Every scenario is validated at load time, so a broken definition fails fast. */
export const scenarios: readonly ScenarioDefinition[] = [
  openMeeting,
  projectTeam,
  techPanel,
  rustVsCDebate,
  officeChaos,
  incidentBenchmark,
].map((s) => ScenarioDefinitionSchema.parse(s));

export function findScenario(id: string): ScenarioDefinition | undefined {
  return scenarios.find((s) => s.id === id);
}
