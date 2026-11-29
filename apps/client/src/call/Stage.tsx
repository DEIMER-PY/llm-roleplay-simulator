import { useEffect, useRef, useState } from "react";
import { Animated, Easing, type LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from "react-native-svg";
import { font, radius, studio, type } from "../ui/theme.ts";
import { useReducedMotion } from "../ui/useReducedMotion.ts";
import { useSvgId } from "../ui/useSvgId.ts";
import { Seat } from "./Seat.tsx";
import type { SeatView } from "./seats.ts";

interface Props {
  seats: SeatView[];
  /** Main line in the middle of the table (who speaks to whom, or the session state). */
  title: string;
  subtitle?: string;
  compact?: boolean;
  /** Role line under each name; off where the roles are listed elsewhere (the lobby). */
  captions?: boolean;
}

interface Px {
  x: number;
  y: number;
}

const PAD = 12;
const PLATE = 28; // gap + name plate
const CAPTION = 20; // gap + role line

/**
 * The meeting room seen from above: a walnut table with a chair per seat. Labels point
 * away from the table (far side above the face, near side below), and the table and its
 * text are sized from the space left, so nothing ever lands on anything else. The
 * speaker's voice travels to the addressee as a beam.
 */
export function Stage({ seats, title, subtitle, compact = false, captions = true }: Props) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const lightId = useSvgId("stage-light");
  const woodId = useSvgId("stage-wood");
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox({ w: width, h: height });
  };

  // A full cast on a narrow screen: smaller seats and no caption, so the plates never collide.
  const crowded = compact && seats.length > 6;
  const showCaptions = captions && !crowded;
  const size = crowded ? 38 : compact ? 46 : Math.min(box.w, box.h) > 520 ? 70 : 56;
  const ring = size + 12;
  const seatW = size * 2.1;
  const label = PLATE + (showCaptions ? CAPTION : 0);

  // Faces sit on this ellipse; the outward labels must still fit inside the room.
  const rx = Math.max(0, box.w / 2 - seatW / 2 - PAD);
  const ry = Math.max(0, box.h / 2 - ring / 2 - label - PAD);
  const center = (s: SeatView): Px => ({ x: box.w / 2 + s.x * rx, y: box.h / 2 + s.y * ry });
  const above = (s: SeatView) => s.y < -0.25;

  // The table stays clear of faces and of the plates of the seats at its ends.
  const tx = Math.max(56, Math.min(rx - ring / 2 - 10, rx - seatW / 2 - 6));
  const ty = Math.max(28, ry - ring / 2 - 8);

  const speaker = seats.find((s) => s.speaking && !s.isUser);
  const target = seats.find((s) => s.addressed);

  return (
    <View style={styles.room} onLayout={onLayout}>
      {box.w > 0 ? (
        <>
          <Svg width={box.w} height={box.h} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <RadialGradient id={lightId} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#7C6CFF" stopOpacity={0.22} />
                <Stop offset="1" stopColor="#7C6CFF" stopOpacity={0} />
              </RadialGradient>
              <LinearGradient id={woodId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={studio.tableTop} />
                <Stop offset="1" stopColor={studio.table} />
              </LinearGradient>
            </Defs>
            <Ellipse
              cx={box.w / 2}
              cy={box.h / 2}
              rx={rx + ring}
              ry={ry + ring}
              fill={`url(#${lightId})`}
            />
            {seats.map((s) => {
              const c = center(s);
              // the chair sits just behind the face, pushed away from the table
              const push = ring * 0.18;
              const len = Math.hypot(s.x, s.y) || 1;
              return (
                <Circle
                  key={`chair-${s.id}`}
                  cx={c.x + (s.x / len) * push}
                  cy={c.y + (s.y / len) * push}
                  r={ring / 2 + 7}
                  fill={studio.chair}
                  stroke="#FFFFFF"
                  strokeOpacity={0.06}
                />
              );
            })}
            <Ellipse
              cx={box.w / 2}
              cy={box.h / 2 + 8}
              rx={tx}
              ry={ty}
              fill="#000000"
              opacity={0.35}
            />
            <Ellipse
              cx={box.w / 2}
              cy={box.h / 2}
              rx={tx}
              ry={ty}
              fill={`url(#${woodId})`}
              stroke={studio.tableEdge}
              strokeWidth={3}
            />
            {[0.35, 0.6, 0.82].map((k) => (
              <Path
                key={k}
                d={`M ${box.w / 2 - tx * k} ${box.h / 2 - ty * (1 - k) * 0.5} Q ${box.w / 2} ${
                  box.h / 2 - ty * k * 0.55
                } ${box.w / 2 + tx * k} ${box.h / 2 - ty * (1 - k) * 0.5}`}
                stroke="#FFFFFF"
                strokeOpacity={0.06}
                strokeWidth={1.5}
                fill="none"
              />
            ))}
            <Ellipse
              cx={box.w / 2}
              cy={box.h / 2 - ty * 0.12}
              rx={tx * 0.86}
              ry={ty * 0.7}
              fill="#FFFFFF"
              opacity={0.05}
            />
          </Svg>

          <View
            style={[
              styles.tableText,
              {
                width: tx * 1.45,
                height: Math.min(ty * 1.5, 56),
                left: box.w / 2 - (tx * 1.45) / 2,
                top: box.h / 2 - Math.min(ty * 1.5, 56) / 2,
              },
            ]}
          >
            <Text
              style={[styles.tableTitle, compact && { fontSize: type.sm }]}
              numberOfLines={ty > 44 ? 2 : 1}
              accessibilityLiveRegion="polite"
            >
              {title}
            </Text>
            {subtitle && ty > 40 ? (
              <Text style={styles.tableSub} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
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
            const up = above(s);
            return (
              <View
                key={s.id}
                style={[
                  styles.seat,
                  {
                    left: c.x - seatW / 2,
                    top: up ? c.y - ring / 2 - label : c.y - ring / 2,
                    width: seatW,
                  },
                ]}
              >
                <Seat seat={s} size={size} bare={!showCaptions} labelAbove={up} />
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
  tableText: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    overflow: "hidden",
  },
  tableTitle: {
    color: studio.tableText,
    fontFamily: font.displaySemi,
    fontSize: type.md,
    textAlign: "center",
    textShadowColor: "rgba(0, 0, 0, 0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  tableSub: {
    color: studio.tableText,
    opacity: 0.75,
    fontFamily: font.body,
    fontSize: type.xs,
    textAlign: "center",
  },
  seat: { position: "absolute", alignItems: "center" },
  beam: {
    position: "absolute",
    height: 2,
    borderRadius: 1,
    backgroundColor: "rgba(59, 214, 138, 0.5)",
    justifyContent: "center",
  },
  pulse: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: studio.onAir,
    boxShadow: "0 0 10px rgba(59, 214, 138, 0.9)",
  },
});
