import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { font, radius, space, studio, type } from "../ui/theme.ts";

type IconName = ComponentProps<typeof Ionicons>["name"];

export interface Control {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  on?: boolean;
  disabled?: boolean;
}

interface Props {
  controls: Control[];
  end?: { label: string; onPress: () => void };
  /** Left side: live tally and elapsed time. */
  status: { live: boolean; label: string; elapsed: string };
  compact?: boolean;
}

/** Call controls in the style of a meeting app: toggles in the middle, hang-up on the right. */
export function ControlBar({ controls, end, status, compact = false }: Props) {
  return (
    <View style={[styles.bar, compact && styles.barCompact]}>
      {!compact ? (
        <View style={styles.status}>
          <View
            style={[
              styles.tally,
              { backgroundColor: status.live ? studio.hangUp : studio.seatMuted },
            ]}
          />
          <Text style={styles.statusText}>{status.label}</Text>
          <Text style={styles.elapsed}>{status.elapsed}</Text>
        </View>
      ) : null}

      <View style={[styles.center, compact && styles.centerCompact]}>
        {controls.map((c) => (
          <Pressable
            key={c.key}
            onPress={c.onPress}
            disabled={c.disabled}
            accessibilityRole="button"
            accessibilityLabel={c.label}
            accessibilityState={{ disabled: c.disabled, selected: c.on }}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.control,
              c.on && styles.controlOn,
              (pressed || hovered) && !c.disabled && styles.controlHover,
              c.disabled && styles.disabled,
            ]}
          >
            <Ionicons name={c.icon} size={20} color={c.on ? studio.ink : studio.seatText} />
            {!compact ? (
              <Text style={[styles.label, c.on && { color: studio.ink }]} numberOfLines={1}>
                {c.label}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </View>

      <View style={[styles.right, compact && styles.rightCompact]}>
        {end ? (
          <Pressable
            onPress={end.onPress}
            accessibilityRole="button"
            accessibilityLabel={end.label}
            style={({ pressed }) => [styles.end, pressed && { opacity: 0.85 }]}
          >
            <Ionicons name="call" size={18} color="#fff" style={styles.hangIcon} />
            {!compact ? <Text style={styles.endText}>{end.label}</Text> : null}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: studio.ink,
  },
  barCompact: { paddingHorizontal: space.md, paddingVertical: space.sm },
  status: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.sm },
  tally: { width: 10, height: 10, borderRadius: 5 },
  statusText: { color: studio.seatText, fontFamily: font.bodyBold, fontSize: type.sm },
  elapsed: {
    color: studio.seatMuted,
    fontFamily: font.body,
    fontSize: type.sm,
    fontVariant: ["tabular-nums"],
  },
  center: { flexDirection: "row", gap: space.sm, justifyContent: "center", flexShrink: 1 },
  control: {
    minWidth: 56,
    height: 56,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    backgroundColor: studio.control,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  controlOn: { backgroundColor: studio.onAir },
  controlHover: { backgroundColor: studio.controlOn },
  disabled: { opacity: 0.4 },
  label: { color: studio.seatText, fontFamily: font.body, fontSize: type.xs },
  centerCompact: { flex: 1, justifyContent: "flex-start" },
  right: { flex: 1, alignItems: "flex-end" },
  rightCompact: { flex: 0, flexShrink: 0 },
  end: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    height: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: studio.hangUp,
  },
  hangIcon: { transform: [{ rotate: "135deg" }] },
  endText: { color: "#fff", fontFamily: font.bodyBold, fontSize: type.sm },
});
