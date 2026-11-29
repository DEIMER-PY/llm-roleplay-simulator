import { useEffect, useRef, useState } from "react";
import { Animated, Easing, type LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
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
const EDGE = 7; // visible thickness of the table top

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
  const clipId = useSvgId("stage-clip");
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
  const ty = Math.max(28, ry - ring / 2 - 8 - EDGE);
  const cx = box.w / 2;
  const cy = box.h / 2;
  const corner = Math.min(ty, tx) * 0.9;
  // planks run along the table, one every ~26px
  const plankCount = Math.max(2, Math.round((ty * 2) / 26));
  const planks = Array.from(
    { length: plankCount - 1 },
    (_, i) => cy - ty + ((i + 1) * ty * 2) / plankCount,
  );
  // The table's long axis: chairs and places face the nearest point on it, so seats on
  // the long sides sit square to the table and only the ends turn.
  const spine = Math.max(0, tx - corner);
  const onSpine = (p: Px): Px => ({ x: Math.min(cx + spine, Math.max(cx - spine, p.x)), y: cy });
  // a notepad and a cup in front of each seat, when the table is deep enough to hold them
  const props = ty >= 44 && tx >= 120;

  const speaker = seats.find((s) => s.speaking && !s.isUser);
  const target = seats.find((s) => s.addressed);

  return (
    <View style={styles.room} onLayout={onLayout}>
      {box.w > 0 ? (
        <>
          <Svg width={box.w} height={box.h} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <RadialGradient id={lightId} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.08} />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
              </RadialGradient>
              <LinearGradient id={woodId} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={studio.tableTop} />
                <Stop offset="1" stopColor={studio.table} />
              </LinearGradient>
              <ClipPath id={clipId}>
                <Rect x={cx - tx} y={cy - ty} width={tx * 2} height={ty * 2} rx={corner} />
              </ClipPath>
            </Defs>
            <Ellipse cx={cx} cy={cy} rx={rx + ring} ry={ry + ring} fill={`url(#${lightId})`} />
            {seats.map((s) => (
              <Chair key={`chair-${s.id}`} at={center(s)} from={onSpine(center(s))} ring={ring} />
            ))}
            {/* the table: drop shadow, its thickness, then the top */}
            <Rect
              x={cx - tx - 4}
              y={cy - ty + 14}
              width={tx * 2 + 8}
              height={ty * 2}
              rx={corner + 4}
              fill="#000000"
              opacity={0.45}
            />
            <Rect
              x={cx - tx}
              y={cy - ty + EDGE}
              width={tx * 2}
              height={ty * 2}
              rx={corner}
              fill={studio.tableEdge}
            />
            <Rect
              x={cx - tx}
              y={cy - ty}
              width={tx * 2}
              height={ty * 2}
              rx={corner}
              fill={`url(#${woodId})`}
            />
            <G clipPath={`url(#${clipId})`}>
              {planks.map((y) => (
                <Line
                  key={`plank-${y}`}
                  x1={cx - tx}
                  x2={cx + tx}
                  y1={y}
                  y2={y}
                  stroke="#000000"
                  strokeOpacity={0.18}
                />
              ))}
              {planks.map((y, i) => (
                <Path
                  key={`grain-${y}`}
                  d={`M ${cx - tx} ${y - 6} C ${cx - tx * 0.4} ${y - 10 - (i % 2) * 4} ${
                    cx + tx * 0.2
                  } ${y - 2} ${cx + tx} ${y - 7}`}
                  stroke="#FFFFFF"
                  strokeOpacity={0.07}
                  fill="none"
                />
              ))}
              <Ellipse
                cx={cx - tx * 0.35}
                cy={cy - ty * 0.75}
                rx={tx * 0.7}
                ry={ty * 0.45}
                fill="#FFFFFF"
                opacity={0.06}
              />
            </G>
            <Rect
              x={cx - tx + 1}
              y={cy - ty + 1}
              width={tx * 2 - 2}
              height={ty * 2 - 2}
              rx={corner}
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity={0.14}
              strokeWidth={1.5}
            />
            {/* a leather runner down the middle, where the title sits */}
            <Rect
              x={cx - tx * 0.62}
              y={cy - ty * 0.42}
              width={tx * 1.24}
              height={ty * 0.84}
              rx={Math.min(ty * 0.42, 14)}
              fill="#000000"
              opacity={0.22}
            />
            {props
              ? seats.map((s) => (
                  <Place
                    key={`place-${s.id}`}
                    seat={center(s)}
                    from={onSpine(center(s))}
                    reach={corner * 0.72}
                    size={size}
                  />
                ))
              : null}
          </Svg>

          <View
            style={[
              styles.tableText,
              {
                width: tx * 1.2,
                height: Math.min(ty * (props ? 0.84 : 1.5), 56),
                left: cx - (tx * 1.2) / 2,
                top: cy - Math.min(ty * (props ? 0.84 : 1.5), 56) / 2,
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

/** Rotation (degrees) that points a shape's local +y from `from` towards `to`. */
const facing = (from: Px, to: Px) =>
  (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI - 90;

/** An office chair seen from above, its backrest away from the table. */
function Chair({ at, from, ring }: { at: Px; from: Px; ring: number }) {
  const back = ring * 1.12;
  return (
    <G transform={`translate(${at.x} ${at.y}) rotate(${facing(from, at)})`}>
      <Rect
        x={-ring * 0.58}
        y={-ring * 0.3}
        width={ring * 0.13}
        height={ring * 0.62}
        rx={ring * 0.06}
        fill={studio.chairArm}
      />
      <Rect
        x={ring * 0.45}
        y={-ring * 0.3}
        width={ring * 0.13}
        height={ring * 0.62}
        rx={ring * 0.06}
        fill={studio.chairArm}
      />
      <Rect
        x={-ring * 0.47}
        y={-ring * 0.45}
        width={ring * 0.94}
        height={ring * 0.92}
        rx={ring * 0.24}
        fill={studio.chair}
      />
      <Rect
        x={-back / 2}
        y={ring * 0.4}
        width={back}
        height={ring * 0.26}
        rx={ring * 0.13}
        fill={studio.chairArm}
        stroke="#FFFFFF"
        strokeOpacity={0.08}
      />
    </G>
  );
}

/** A notepad, a pen and a cup on the table in front of a seat. */
function Place({ seat, from, reach, size }: { seat: Px; from: Px; reach: number; size: number }) {
  const d = Math.hypot(seat.x - from.x, seat.y - from.y) || 1;
  const at = {
    x: from.x + ((seat.x - from.x) / d) * reach,
    y: from.y + ((seat.y - from.y) / d) * reach,
  };
  const w = size * 0.3;
  const h = size * 0.38;
  return (
    <G transform={`translate(${at.x} ${at.y}) rotate(${facing(at, seat)})`}>
      <Rect x={-w * 0.9} y={-h / 2} width={w} height={h} rx={2} fill={studio.paper} />
      {[0.25, 0.45, 0.65].map((k) => (
        <Line
          key={k}
          x1={-w * 0.78}
          x2={-w * 0.12}
          y1={-h / 2 + h * k}
          y2={-h / 2 + h * k}
          stroke="#000000"
          strokeOpacity={0.18}
        />
      ))}
      <Line
        x1={-w * 0.02}
        y1={-h * 0.42}
        x2={w * 0.08}
        y2={h * 0.3}
        stroke={studio.ink}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Circle cx={w * 0.55} cy={h * 0.1} r={size * 0.09} fill={studio.paper} />
      <Circle cx={w * 0.55} cy={h * 0.1} r={size * 0.06} fill={studio.coffee} />
    </G>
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
