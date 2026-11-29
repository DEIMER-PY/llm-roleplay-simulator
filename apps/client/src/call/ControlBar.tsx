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
  /** Floating tray above the bar (reaction picker). */
  tray?: React.ReactNode;
  compact?: boolean;
}

/** Call controls in the style of a meeting app: toggles in the middle, hang-up on the right. */
export function ControlBar({ controls, end, tray, compact = false }: Props) {
  return (
    <View style={[styles.bar, compact && styles.barCompact]}>
      {tray ? <View style={styles.tray}>{tray}</View> : null}
      {!compact ? <View style={styles.spacer} /> : null}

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
              compact && styles.controlCompact,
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
            style={({ pressed }) => [
              styles.end,
              compact && styles.endCompact,
              pressed && { opacity: 0.85 },
            ]}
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
  spacer: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  tray: {
    position: "absolute",
    bottom: "100%",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 2,
  },
  center: {
    flexDirection: "row",
    gap: space.sm,
    justifyContent: "center",
    flexShrink: 1,
    minWidth: 0,
  },
  control: {
    minWidth: 48,
    flexShrink: 1,
    height: 56,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    backgroundColor: studio.control,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  /** Narrow screens: the controls share the row instead of pushing hang-up off screen. */
  controlCompact: { flex: 1, minWidth: 0, maxWidth: 56, height: 48, paddingHorizontal: 0 },
  controlOn: { backgroundColor: studio.onAir },
  controlHover: { backgroundColor: studio.controlOn },
  disabled: { opacity: 0.4 },
  label: { color: studio.seatText, fontFamily: font.body, fontSize: type.xs },
  centerCompact: { flex: 1, justifyContent: "flex-start" },
  /** Never narrower than the hang-up button, so the middle gives way instead. */
  right: { flexGrow: 1, flexShrink: 0, flexBasis: 0, alignItems: "flex-end", minWidth: 132 },
  rightCompact: { flexGrow: 0, flexShrink: 0, flexBasis: "auto", minWidth: 0 },
  end: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    height: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: studio.hangUp,
  },
  endCompact: { height: 48, paddingHorizontal: space.md },
  hangIcon: { transform: [{ rotate: "135deg" }] },
  endText: { color: "#fff", fontFamily: font.bodyBold, fontSize: type.sm },
});
