import type { Speaker } from "@sim/contracts";
import { useState } from "react";
import { type LayoutChangeEvent, ScrollView, StyleSheet, View } from "react-native";
import { radius, space, studio } from "../ui/theme.ts";
import { useReducedMotion } from "../ui/useReducedMotion.ts";
import type { SeatView } from "./seats.ts";
import { Tile } from "./Tile.tsx";

interface Props {
  seats: SeatView[];
  /** Who fills the main tile: the speaker, whoever is about to speak, or the last one. */
  focus?: Speaker;
  compact?: boolean;
}

/** The active speaker large, everyone else in a filmstrip underneath. */
export function SpeakerView({ seats, focus, compact = false }: Props) {
  const reduced = useReducedMotion();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) =>
    setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  const main = seats.find((s) => s.id === focus) ?? seats[0];
  const others = seats.filter((s) => s !== main);
  const stripH = compact ? 72 : 104;
  const mainW = Math.max(0, box.w - space.md * 2);
  const mainH = Math.max(0, box.h - stripH - space.md * 3);
  // Thumbnails share the width so the whole cast stays in view; only a crowd that would
  // shrink them below MIN_THUMB falls back to scrolling the strip.
  const room = box.w - space.md * 2 - space.sm * Math.max(0, others.length - 1);
  const thumbW = Math.max(MIN_THUMB, Math.min(Math.round(stripH * 1.4), room / others.length));

  return (
    <View style={styles.room} onLayout={onLayout}>
      {box.w > 0 && main ? (
        <>
          <View style={styles.main}>
            <Tile seat={main} width={mainW} height={mainH} reduced={reduced} />
          </View>
          <ScrollView
            horizontal
            style={{ height: stripH, flexGrow: 0 }}
            contentContainerStyle={styles.strip}
            showsHorizontalScrollIndicator={false}
          >
            {others.map((seat) => (
              <Tile
                key={seat.id}
                seat={seat}
                width={Math.floor(thumbW)}
                height={stripH}
                reduced={reduced}
                mini
              />
            ))}
          </ScrollView>
        </>
      ) : null}
    </View>
  );
}

const MIN_THUMB = 88;

const styles = StyleSheet.create({
  room: {
    flex: 1,
    backgroundColor: studio.wall,
    borderRadius: radius.lg,
    overflow: "hidden",
    paddingBottom: space.md,
  },
  main: { padding: space.md, paddingBottom: space.md },
  strip: { gap: space.sm, paddingHorizontal: space.md, alignItems: "center" },
});
