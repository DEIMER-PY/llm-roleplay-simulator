import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import { font, radius, studio, type } from "../ui/theme.ts";
import { Face, LevelBars } from "./Seat.tsx";
import type { SeatView } from "./seats.ts";

interface Props {
  seat: SeatView;
  width: number;
  height: number;
  reduced: boolean;
  /** Small filmstrip tile: no caption, smaller plate. */
  mini?: boolean;
}

/** A video-call tile: the face centered on a dark panel, name plate in the corner. */
export function Tile({ seat, width, height, reduced, mini = false }: Props) {
  const face = Math.max(28, Math.min(width, height) * (mini ? 0.62 : 0.56));
  const talking = seat.speaking && seat.mood !== "thinking";
  return (
    <View
      style={[
        styles.tile,
        { width, height },
        seat.speaking && styles.onAir,
        seat.addressed && !seat.speaking && styles.addressed,
      ]}
      accessibilityLabel={`${seat.name}, ${seat.caption}`}
      accessibilityState={{ selected: seat.speaking }}
    >
      <View style={[styles.glow, { backgroundColor: seat.color }]} pointerEvents="none" />
      <Face seat={seat} size={face} reduced={reduced} />
      <View style={[styles.plate, mini && styles.plateMini]}>
        <View style={[styles.pill, talking && styles.pillOnAir]}>
          {talking ? <LevelBars active={!reduced} /> : null}
          <Text
            style={[styles.name, mini && { fontSize: type.xs }, talking && { color: studio.ink }]}
            numberOfLines={1}
          >
            {seat.name}
          </Text>
        </View>
        {!mini && seat.caption ? (
          <Text style={styles.caption} numberOfLines={1}>
            {seat.caption}
          </Text>
        ) : null}
      </View>
      {seat.handRaised ? (
        <View style={styles.hand} accessibilityLabel="✋">
          <Ionicons name="hand-left" size={14} color={studio.ink} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: radius.md,
    backgroundColor: studio.table,
    borderWidth: 3,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  onAir: { borderColor: studio.onAir },
  addressed: { borderColor: studio.seatText, borderStyle: "dashed" },
  glow: { ...StyleSheet.absoluteFill, opacity: 0.12 },
  plate: {
    position: "absolute",
    left: 8,
    bottom: 8,
    right: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
  },
  plateMini: { left: 4, bottom: 4, right: 4 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: studio.plate,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    maxWidth: "70%",
  },
  pillOnAir: { backgroundColor: studio.onAir },
  name: { color: studio.seatText, fontFamily: font.bodyBold, fontSize: type.sm, flexShrink: 1 },
  caption: {
    color: studio.seatMuted,
    fontFamily: font.body,
    fontSize: type.xs,
    flexShrink: 1,
  },
  hand: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: studio.onAir,
    borderRadius: radius.pill,
    padding: 5,
  },
});
