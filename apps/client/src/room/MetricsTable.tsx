import { type ScenarioDefinition, summarizeBenchmark } from "@sim/contracts";
import { StyleSheet, Text, View } from "react-native";
import type { UiCopy } from "../i18n/ui.ts";
import { font, radius, space, studio, type } from "../ui/theme.ts";
import type { RoomTurn } from "./reducer.ts";

const fmt = (n: number | undefined, digits = 0) => (n === undefined ? "—" : n.toFixed(digits));

/**
 * Live per-model scoreboard for benchmark scenarios (same numbers the judge sees). The
 * fastest model's speed gets a bar at full width so the race is readable at a glance.
 */
export function MetricsTable({
  scenario,
  turns,
  t,
  floating = true,
}: {
  scenario: ScenarioDefinition;
  turns: readonly RoomTurn[];
  t: UiCopy;
  /** Overlay in the stage's corner (desktop) or a block in the page flow (phones). */
  floating?: boolean;
}) {
  const rows = summarizeBenchmark(
    scenario.cast.map((p) => p.id),
    turns,
  );
  const best = Math.max(1, ...rows.map((r) => r.tokensPerSecond ?? 0));
  return (
    <View style={[styles.card, floating && styles.floating]} accessibilityLabel={t.metrics.title}>
      <Text style={styles.title}>{t.metrics.title}</Text>
      <View style={styles.row}>
        <Text style={[styles.head, styles.name]}>{t.metrics.name}</Text>
        <Text style={[styles.head, styles.cell]}>{t.metrics.turns}</Text>
        <Text style={[styles.head, styles.cell]}>{t.metrics.errors}</Text>
        <Text style={[styles.head, styles.cell]}>{t.metrics.ttft}</Text>
        <Text style={[styles.head, styles.cell]}>{t.metrics.speed}</Text>
      </View>
      {rows.map((r) => {
        const persona = scenario.cast.find((p) => p.id === r.speaker);
        const color = persona?.color ?? studio.seatText;
        return (
          <View key={r.speaker} style={styles.entry}>
            <View style={styles.row}>
              <View style={[styles.name, styles.nameCell]}>
                <View style={[styles.dot, { backgroundColor: color }]} />
                <Text style={styles.value} numberOfLines={1}>
                  {persona?.name ?? r.speaker}
                </Text>
              </View>
              <Text style={[styles.cell, styles.value]}>{r.turns}</Text>
              <Text style={[styles.cell, styles.value, r.errors > 0 && styles.bad]}>
                {r.errors}
              </Text>
              <Text style={[styles.cell, styles.value]}>
                {r.avgTtftMs === undefined ? "—" : `${fmt(r.avgTtftMs)} ms`}
              </Text>
              <Text style={[styles.cell, styles.value]}>{fmt(r.tokensPerSecond, 1)}</Text>
            </View>
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  { width: `${((r.tokensPerSecond ?? 0) / best) * 100}%`, backgroundColor: color },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space.md,
    gap: 6,
    borderRadius: radius.md,
    backgroundColor: "rgba(8, 14, 24, 0.88)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  floating: { position: "absolute", top: space.md, left: space.md, width: 300, maxWidth: "46%" },
  title: { color: studio.onAir, fontFamily: font.displaySemi, fontSize: type.sm },
  entry: { gap: 3 },
  row: { flexDirection: "row", alignItems: "center" },
  head: { color: studio.seatMuted, fontFamily: font.body, fontSize: 11 },
  name: { flex: 2 },
  nameCell: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  cell: { flex: 1, textAlign: "right" },
  value: {
    color: studio.seatText,
    fontFamily: font.body,
    fontSize: type.xs,
    fontVariant: ["tabular-nums"],
  },
  bad: { color: "#F0656A" },
  track: { height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.08)" },
  fill: { height: 3, borderRadius: 2 },
});
