import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { font, radius, studio, type } from "../ui/theme.ts";
import { useReducedMotion } from "../ui/useReducedMotion.ts";
import type { SeatView } from "./seats.ts";

interface Props {
  seat: SeatView;
  size: number;
}

/**
 * One participant at the table: an initial badge in the persona's color, an amber
 * "on air" ring and halo while they hold the floor, and a name plate with live level bars.
 */
export function Seat({ seat, size }: Props) {
  const reduced = useReducedMotion();
  const halo = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!seat.speaking || reduced) {
      halo.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(halo, {
        toValue: 1,
        duration: 1400,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [seat.speaking, reduced, halo]);

  const ring = seat.speaking ? studio.onAir : seat.addressed ? studio.seatText : "transparent";
  const status = seat.speaking ? "speaking" : seat.addressed ? "addressed" : "listening";

  return (
    <View
      style={[styles.wrap, { width: size * 2.1 }]}
      accessibilityLabel={`${seat.name}, ${seat.caption}`}
      accessibilityState={{ selected: seat.speaking }}
    >
      <View
        style={{
          width: size + 12,
          height: size + 12,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {seat.speaking ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.halo,
              {
                width: size + 12,
                height: size + 12,
                opacity: reduced
                  ? 0.6
                  : halo.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
                transform: [
                  {
                    scale: reduced
                      ? 1.08
                      : halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }),
                  },
                ],
              },
            ]}
          />
        ) : null}
        <View
          style={[
            styles.ring,
            {
              width: size + 12,
              height: size + 12,
              borderColor: ring,
              borderStyle: seat.addressed && !seat.speaking ? "dashed" : "solid",
            },
          ]}
        >
          <View
            style={[
              styles.badge,
              {
                width: size,
                height: size,
                backgroundColor: seat.color,
                opacity: status === "listening" ? 0.82 : 1,
              },
            ]}
          >
            <Text style={[styles.initial, { fontSize: size * 0.42 }]}>
              {seat.name.slice(0, 1).toUpperCase()}
            </Text>
          </View>
        </View>
        {seat.handRaised ? (
          <View style={styles.hand} accessibilityLabel="✋">
            <Ionicons name="hand-left" size={14} color={studio.ink} />
          </View>
        ) : null}
      </View>

      <View style={[styles.plate, seat.speaking && styles.plateOnAir]}>
        {seat.speaking ? <LevelBars active={!reduced} /> : null}
        <Text style={[styles.name, seat.speaking && { color: studio.ink }]} numberOfLines={1}>
          {seat.name}
        </Text>
      </View>
      <Text style={styles.caption} numberOfLines={1}>
        {seat.caption}
      </Text>
    </View>
  );
}

/** Three bars bouncing out of phase, like a voice level meter. */
function LevelBars({ active }: { active: boolean }) {
  const bars = useRef([0, 1, 2].map(() => new Animated.Value(0.4))).current;
  useEffect(() => {
    if (!active) return;
    const loops = bars.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 1, duration: 260 + i * 90, useNativeDriver: false }),
          Animated.timing(v, { toValue: 0.3, duration: 300 + i * 70, useNativeDriver: false }),
        ]),
      ),
    );
    for (const l of loops) l.start();
    return () => {
      for (const l of loops) l.stop();
    };
  }, [active, bars]);
  return (
    <View style={styles.bars} importantForAccessibility="no-hide-descendants">
      {bars.map((v, i) => (
        <Animated.View
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed set of three bars
          key={i}
          style={[styles.bar, { transform: [{ scaleY: v }] }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: 4 },
  halo: { position: "absolute", borderRadius: radius.pill, backgroundColor: studio.onAirSoft },
  ring: {
    borderWidth: 3,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 6px 16px rgba(0, 0, 0, 0.35)",
  },
  initial: { color: "#fff", fontFamily: font.display },
  hand: {
    position: "absolute",
    top: 0,
    right: 0,
    backgroundColor: studio.onAir,
    borderRadius: radius.pill,
    padding: 5,
  },
  plate: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: studio.plate,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
    maxWidth: "100%",
  },
  plateOnAir: { backgroundColor: studio.onAir },
  name: { color: studio.seatText, fontFamily: font.bodyBold, fontSize: type.sm, flexShrink: 1 },
  caption: {
    color: studio.seatMuted,
    fontFamily: font.body,
    fontSize: type.xs,
    textAlign: "center",
    maxWidth: "100%",
  },
  bars: { flexDirection: "row", alignItems: "center", gap: 2, height: 12 },
  bar: { width: 3, height: 12, borderRadius: 2, backgroundColor: studio.ink },
});
