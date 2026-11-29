import type Ionicons from "@expo/vector-icons/Ionicons";
import type { Emblem, ScenarioKind } from "@sim/contracts";
import type { ComponentProps } from "react";

export type IconName = ComponentProps<typeof Ionicons>["name"];

/** How each specialty is drawn; scenarios only name the specialty. */
export const EMBLEM_ICON: Record<Emblem, IconName> = {
  api: "git-network-outline",
  ui: "browsers-outline",
  data: "server-outline",
  qa: "bug-outline",
  review: "shield-checkmark-outline",
  deploy: "rocket-outline",
  ai: "sparkles-outline",
  lead: "compass-outline",
  skeptic: "help-circle-outline",
  ideas: "bulb-outline",
  metrics: "stats-chart-outline",
  code: "code-slash-outline",
  product: "cube-outline",
  people: "people-outline",
  finance: "cash-outline",
  mic: "mic-outline",
  systems: "cog-outline",
  chip: "hardware-chip-outline",
  design: "color-palette-outline",
  plan: "clipboard-outline",
  globe: "globe-outline",
  pager: "pulse-outline",
  cloud: "cloud-outline",
};

export const KIND_ICON: Record<ScenarioKind, IconName> = {
  meeting: "people",
  panel: "briefcase",
  debate: "mic",
  immersion: "chatbubbles",
  benchmark: "speedometer",
};
