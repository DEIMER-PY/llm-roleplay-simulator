import { type ScenarioDefinition, summarizeBenchmark } from "@sim/contracts";
import { StyleSheet, Text, View } from "react-native";
import type { UiCopy } from "../i18n/ui.ts";
import { radius, space, type Theme, useTheme } from "../ui/theme.ts";
import type { RoomTurn } from "./reducer.ts";

const fmt = (n: number | undefined, digits = 0) => (n === undefined ? "—" : n.toFixed(digits));

/** Live per-model scoreboard for benchmark scenarios; same numbers the judge sees. */
export function MetricsTable({
  scenario,
  turns,
  t,
}: {
  scenario: ScenarioDefinition;
  turns: readonly RoomTurn[];
  t: UiCopy;
}) {
  const theme = useTheme();
  const s = styles(theme);
  const rows = summarizeBenchmark(
    scenario.cast.map((p) => p.id),
    turns,
  );
  const header = [t.metrics.turns, t.metrics.errors, `${t.metrics.ttft} ms`, t.metrics.speed];
  return (
    <View style={s.card} accessibilityLabel={t.metrics.title}>
      <View style={s.row}>
        <Text style={[s.head, s.name]}>{t.metrics.name}</Text>
        {header.map((h) => (
          <Text key={h} style={[s.head, s.cell]}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map((r) => {
        const persona = scenario.cast.find((p) => p.id === r.speaker);
        return (
          <View key={r.speaker} style={s.row}>
            <Text style={[s.name, s.value, { color: persona?.color ?? theme.text }]}>
              {persona?.name ?? r.speaker}
            </Text>
            <Text style={[s.cell, s.value]}>{r.turns}</Text>
            <Text style={[s.cell, s.value, r.errors > 0 && { color: theme.danger }]}>
              {r.errors}
            </Text>
            <Text style={[s.cell, s.value]}>{fmt(r.avgTtftMs)}</Text>
            <Text style={[s.cell, s.value]}>{fmt(r.tokensPerSecond, 1)}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      marginHorizontal: space.lg,
      marginTop: space.sm,
      padding: space.sm,
      borderRadius: radius.md,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      gap: 2,
      maxWidth: 860,
      width: "100%",
      alignSelf: "center",
    },
    row: { flexDirection: "row", alignItems: "center" },
    head: { color: theme.muted, fontSize: 11, fontWeight: "700" },
    name: { flex: 2 },
    cell: { flex: 1, textAlign: "right" },
    value: { color: theme.text, fontSize: 13, fontVariant: ["tabular-nums"] },
  });
