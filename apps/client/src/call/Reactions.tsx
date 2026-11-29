import { type Reaction, ReactionSchema } from "@sim/contracts";
import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { radius, space, studio } from "../ui/theme.ts";
import { useReducedMotion } from "../ui/useReducedMotion.ts";

/** The reactions the user can send, as a small floating tray. */
export function ReactionPicker({
  onPick,
  label,
}: {
  onPick: (r: Reaction) => void;
  label: string;
}) {
  return (
    <View style={styles.picker} accessibilityRole="toolbar" accessibilityLabel={label}>
      {ReactionSchema.options.map((r) => (
        <Pressable
          key={r}
          onPress={() => onPick(r)}
          accessibilityRole="button"
          accessibilityLabel={r}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            styles.pick,
            (pressed || hovered) && styles.pickHover,
          ]}
        >
          <Text style={styles.pickText}>{r}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Reactions rising from the user's side of the room and fading out. */
export function ReactionBurst({ reactions }: { reactions: { id: number; reaction: Reaction }[] }) {
  return (
    <View style={styles.burst} pointerEvents="none">
      {reactions.map((r) => (
        <Floating key={r.id} id={r.id} reaction={r.reaction} />
      ))}
    </View>
  );
}

function Floating({ id, reaction }: { id: number; reaction: Reaction }) {
  const reduced = useReducedMotion();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, {
      toValue: 1,
      duration: reduced ? 1600 : 2400,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [t, reduced]);
  const drift = ((id * 37) % 60) - 30; // spread bursts sideways, stable per reaction
  return (
    <Animated.Text
      style={[
        styles.floating,
        {
          opacity: t.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 1, 1, 0] }),
          transform: reduced
            ? [{ translateX: drift }]
            : [
                { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, drift] }) },
                { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -160] }) },
                { scale: t.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.6, 1.15, 1] }) },
              ],
        },
      ]}
    >
      {reaction}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  picker: {
    flexDirection: "row",
    gap: 4,
    padding: 6,
    borderRadius: radius.pill,
    backgroundColor: studio.control,
    boxShadow: "0 10px 28px rgba(0, 0, 0, 0.4)",
  },
  pick: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  pickHover: { backgroundColor: studio.controlOn },
  pickText: { fontSize: 24 },
  burst: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: space.xl,
    height: 0,
    alignItems: "center",
  },
  floating: { position: "absolute", bottom: 0, fontSize: 34 },
});
