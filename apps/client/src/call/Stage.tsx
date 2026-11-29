import { useEffect, useRef, useState } from "react";
import { Animated, Easing, type LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import { font, radius, studio, type } from "../ui/theme.ts";
import { useReducedMotion } from "../ui/useReducedMotion.ts";
import { Seat } from "./Seat.tsx";
import type { SeatView } from "./seats.ts";

interface Props {
  seats: SeatView[];
  /** Main line in the middle of the table (who speaks to whom, or the session state). */
  title: string;
  subtitle?: string;
  compact?: boolean;
}

interface Px {
  x: number;
  y: number;
}

/**
 * The meeting room seen from above: an oval of seats around a table. The speaker's voice
 * travels to the addressee as a beam, so the director's decisions are visible, not implied.
 */
export function Stage({ seats, title, subtitle, compact = false }: Props) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox({ w: width, h: height });
  };

  // A full cast on a narrow screen: smaller seats and no caption, so the plates never collide.
  const crowded = compact && seats.length > 6;
  const seatSize = crowded ? 38 : compact ? 46 : Math.min(box.w, box.h) > 520 ? 74 : 60;
  const ring = seatSize + 12;
  const seatW = seatSize * 2.1;
  const below = crowded ? 24 : compact ? 40 : 48; // name plate (+ caption) under the badge
  const rx = Math.max(0, box.w / 2 - seatW / 2 - 8);
  const ry = Math.max(0, box.h / 2 - ring / 2 - below - 6);
  const center = (s: SeatView): Px => ({ x: box.w / 2 + s.x * rx, y: box.h / 2 + s.y * ry });

  const tableW = Math.max(120, 2 * rx - seatSize * 2.2);
  const tableH = Math.max(70, 2 * ry - seatSize * 2);
  const speaker = seats.find((s) => s.speaking && !s.isUser);
  const target = seats.find((s) => s.addressed);

  return (
    <View style={styles.room} onLayout={onLayout}>
      {box.w > 0 ? (
        <>
          <View
            pointerEvents="none"
            style={[
              styles.floorLight,
              {
                width: tableW * 1.3,
                height: tableH * 1.3,
                left: box.w / 2 - (tableW * 1.3) / 2,
                top: box.h / 2 - (tableH * 1.3) / 2,
              },
            ]}
          />
          <View
            style={[
              styles.table,
              {
                width: tableW,
                height: tableH,
                left: box.w / 2 - tableW / 2,
                top: box.h / 2 - tableH / 2,
                borderRadius: tableH / 2,
              },
            ]}
          >
            <Text
              style={[styles.tableTitle, compact && { fontSize: type.sm }]}
              numberOfLines={2}
              accessibilityLiveRegion="polite"
            >
              {title}
            </Text>
            {subtitle ? <Text style={styles.tableSub}>{subtitle}</Text> : null}
          </View>

          {speaker && target ? (
            <Beam
              key={`${speaker.id}-${target.id}`}
              from={center(speaker)}
              to={center(target)}
              inset={ring / 2 + 6}
            />
          ) : null}

          {seats.map((s) => {
            const c = center(s);
            return (
              <View
                key={s.id}
                style={[styles.seat, { left: c.x - seatW / 2, top: c.y - ring / 2, width: seatW }]}
              >
                <Seat seat={s} size={seatSize} bare={crowded} />
              </View>
            );
          })}
        </>
      ) : null}
    </View>
  );
}

/** A line from speaker to addressee with a pulse travelling along it. */
function Beam({ from, to, inset }: { from: Px; to: Px; inset: number }) {
  const reduced = useReducedMotion();
  const travel = useRef(new Animated.Value(0)).current;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const full = Math.hypot(dx, dy);
  const len = Math.max(0, full - inset * 2);

  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.timing(travel, {
        toValue: 1,
        duration: 1200,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: false,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, travel]);

  if (len < 8) return null;
  const angle = Math.atan2(dy, dx);
  return (
    <View
      pointerEvents="none"
      style={[
        styles.beam,
        {
          width: len,
          left: (from.x + to.x) / 2 - len / 2,
          top: (from.y + to.y) / 2 - 1,
          transform: [{ rotate: `${angle}rad` }],
        },
      ]}
    >
      <Animated.View
        style={[
          styles.pulse,
          {
            transform: [
              {
                translateX: reduced
                  ? len - 10
                  : travel.interpolate({ inputRange: [0, 1], outputRange: [0, len - 10] }),
              },
            ],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, backgroundColor: studio.wall, overflow: "hidden", borderRadius: radius.lg },
  floorLight: {
    position: "absolute",
    borderRadius: 9999,
    backgroundColor: "rgba(120, 190, 200, 0.06)",
  },
  table: {
    position: "absolute",
    backgroundColor: studio.table,
    borderWidth: 2,
    borderColor: studio.tableEdge,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 2,
    boxShadow: "inset 0 2px 0 rgba(255, 255, 255, 0.06), 0 18px 40px rgba(0, 0, 0, 0.35)",
  },
  tableTitle: {
    color: studio.tableText,
    fontFamily: font.displaySemi,
    fontSize: type.md,
    textAlign: "center",
  },
  tableSub: { color: studio.seatMuted, fontFamily: font.body, fontSize: type.xs },
  seat: { position: "absolute", alignItems: "center" },
  beam: {
    position: "absolute",
    height: 2,
    borderRadius: 1,
    backgroundColor: "rgba(245, 185, 64, 0.45)",
    justifyContent: "center",
  },
  pulse: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: studio.onAir,
    boxShadow: "0 0 10px rgba(245, 185, 64, 0.9)",
  },
});
